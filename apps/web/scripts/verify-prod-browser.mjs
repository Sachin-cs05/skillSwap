/* global process, fetch, setTimeout, WebSocket, console */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, '..');

const PREVIEW_PORT = 4179;
const CDP_PORT = 9339;
const BASE_URL = `http://127.0.0.1:${PREVIEW_PORT}`;

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  throw new Error('Chrome/Chromium binary not found. Set CHROME_BIN to run browser verification.');
}

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // Retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function waitForCdpTarget(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // Retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for Chrome CDP on port ${port}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.exceptions = [];
    this.consoleErrors = [];
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });

    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const details = msg.params?.exceptionDetails;
        const text =
          details?.exception?.description ||
          details?.text ||
          'Uncaught runtime exception';
        this.exceptions.push(text);
      } else if (
        msg.method === 'Runtime.consoleAPICalled' &&
        msg.params?.type === 'error'
      ) {
        const text = (msg.params.args || [])
          .map((a) => a.value ?? a.description ?? '')
          .join(' ');
        this.consoleErrors.push(text);
      }
    });

    await this.send('Page.enable');
    await this.send('Runtime.enable');
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return res?.result?.value;
  }

  close() {
    this.ws.close();
  }
}

function killProcessTree(proc) {
  if (!proc || proc.killed || !proc.pid) return;
  if (process.platform === 'win32') {
    try {
      spawn('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      // Ignore
    }
  } else {
    proc.kill('SIGKILL');
  }
}

async function run() {
  const chromePath = findChrome();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skillswap-prod-smoke-'));

  const previewProc = spawn(
    `npx vite preview --host 127.0.0.1 --port ${PREVIEW_PORT} --strictPort`,
    { cwd: webDir, stdio: 'pipe', shell: true }
  );

  let chromeProc;
  let cdp;

  try {
    await waitForHttp(BASE_URL);

    chromeProc = spawn(
      chromePath,
      [
        '--headless=new',
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${userDataDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        'about:blank',
      ],
      { stdio: 'ignore' }
    );

    const wsUrl = await waitForCdpTarget(CDP_PORT);
    cdp = new CdpClient(wsUrl);
    await cdp.connect();

    const routes = ['/', '/login', '/register'];
    for (const route of routes) {
      await cdp.send('Page.navigate', { url: `${BASE_URL}${route}` });
      await new Promise((r) => setTimeout(r, 1500));

      const snapshot = await cdp.evaluate(`(() => {
        const root = document.getElementById('root');
        return {
          title: document.title,
          rootHtmlLen: root ? root.innerHTML.length : 0,
          textLen: document.body ? document.body.innerText.trim().length : 0,
          sample: document.body ? document.body.innerText.trim().slice(0, 120) : ''
        };
      })()`);

      console.log(`[Smoke] Route ${route}:`, snapshot);

      if (cdp.exceptions.length > 0) {
        throw new Error(`Uncaught JS exception on ${route}:\n${cdp.exceptions.join('\n')}`);
      }
      if (!snapshot || snapshot.rootHtmlLen === 0 || snapshot.textLen === 0) {
        throw new Error(`Blank screen detected on ${route} (rootHtmlLen=${snapshot?.rootHtmlLen})`);
      }
    }

    // Verify hard refresh on /login
    await cdp.send('Page.reload', { ignoreCache: true });
    await new Promise((r) => setTimeout(r, 1500));
    const reloadSnapshot = await cdp.evaluate(`(() => {
      const root = document.getElementById('root');
      return {
        rootHtmlLen: root ? root.innerHTML.length : 0,
        textLen: document.body ? document.body.innerText.trim().length : 0
      };
    })()`);

    if (cdp.exceptions.length > 0) {
      throw new Error(`Uncaught JS exception after hard reload:\n${cdp.exceptions.join('\n')}`);
    }
    if (!reloadSnapshot || reloadSnapshot.rootHtmlLen === 0 || reloadSnapshot.textLen === 0) {
      throw new Error('Blank screen detected after hard reload on /login');
    }

    console.log('[Smoke] Production build browser verification PASSED (0 exceptions, all routes rendered).');
  } finally {
    cdp?.close();
    killProcessTree(chromeProc);
    killProcessTree(previewProc);
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // Ignore Windows file lock cleanup delay
    }
  }
}

run()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('[Smoke] FAILED:', err.message);
    process.exit(1);
  });
