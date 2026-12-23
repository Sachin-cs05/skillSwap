import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import console from 'node:console';
import { setTimeout } from 'node:timers';
import { spawn } from 'node:child_process';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chrome/Edge binary found. Set CHROME_PATH to run browser TURN verification.');
}

function buildIceServersFromEnv() {
  const servers = [];
  const stunUrls = (process.env.STUN_SERVERS || 'stun:stun.l.google.com:19302')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (stunUrls.length > 0) {
    servers.push({ urls: stunUrls });
  }

  const turnServer = (process.env.TURN_SERVER || '').trim();
  const turnUsername = (process.env.TURN_USERNAME || '').trim();
  const turnCredential = (process.env.TURN_CREDENTIAL || '').trim();

  if (!turnServer || !turnUsername || !turnCredential) {
    throw new Error('TURN_SERVER, TURN_USERNAME, and TURN_CREDENTIAL must be configured in .env');
  }

  const turnUrls = turnServer.split(',').map((s) => s.trim()).filter(Boolean);
  servers.push({
    urls: turnUrls.length === 1 ? turnUrls[0] : turnUrls,
    username: turnUsername,
    credential: turnCredential,
  });

  return servers;
}

async function waitForCdpWsUrl(port, httpPort) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await globalThis.fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find(
          (t) => t.type === 'page' && t.webSocketDebuggerUrl && t.url && t.url.includes(`:${httpPort}`)
        );
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for Chrome DevTools Protocol');
}

function createCdpClient(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new globalThis.WebSocket(wsUrl);
    let nextId = 1;
    const pending = new Map();

    ws.addEventListener('open', () => {
      resolve({
        call(method, params = {}) {
          const id = nextId++;
          return new Promise((res, rej) => {
            pending.set(id, { res, rej });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        close() {
          ws.close();
        },
      });
    });

    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      }
    });

    ws.addEventListener('error', (err) => reject(err));
  });
}

async function main() {
  const iceServers = buildIceServersFromEnv();
  const chromeBin = findChromeBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'skillswap-turn-verify-'));
  const cdpPort = 9333 + Math.floor(Math.random() * 500);

  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><html><head><title>SkillSwap TURN Verify</title></head><body>OK</body></html>');
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port: httpPort } = server.address();

  const chrome = spawn(
    chromeBin,
    [
      '--headless=new',
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--disable-gpu',
      `--unsafely-treat-insecure-origin-as-secure=http://127.0.0.1:${httpPort}`,
      `http://127.0.0.1:${httpPort}/`,
    ],
    { stdio: 'ignore' }
  );

  let cdp;
  try {
    const wsUrl = await waitForCdpWsUrl(cdpPort, httpPort);
    await new Promise((r) => setTimeout(r, 300));
    cdp = await createCdpClient(wsUrl);
    await cdp.call('Runtime.enable');

    const evalScript = `
      (async () => {
        const iceServers = ${JSON.stringify(iceServers)};
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });

        const pc1 = new RTCPeerConnection({ iceServers, iceTransportPolicy: 'relay' });
        const pc2 = new RTCPeerConnection({ iceServers, iceTransportPolicy: 'relay' });

        const candidateTypes = { pc1: {}, pc2: {} };
        const receivedMessages = [];
        const remoteTrackKinds = [];

        pc1.onicecandidate = (e) => {
          if (e.candidate) {
            const t = e.candidate.type || 'unknown';
            candidateTypes.pc1[t] = (candidateTypes.pc1[t] || 0) + 1;
            pc2.addIceCandidate(e.candidate).catch(() => {});
          }
        };
        pc2.onicecandidate = (e) => {
          if (e.candidate) {
            const t = e.candidate.type || 'unknown';
            candidateTypes.pc2[t] = (candidateTypes.pc2[t] || 0) + 1;
            pc1.addIceCandidate(e.candidate).catch(() => {});
          }
        };

        pc2.ontrack = (e) => {
          remoteTrackKinds.push(e.track.kind);
        };

        stream.getTracks().forEach((track) => {
          pc1.addTrack(track, stream);
          pc2.addTrack(track, stream);
        });

        const dc1 = pc1.createDataChannel('turn-relay-verify');
        const dcReady = new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('DataChannel open timeout')), 15000);
          pc2.ondatachannel = (ev) => {
            const dc2 = ev.channel;
            dc2.onmessage = (msgEv) => {
              receivedMessages.push({ side: 'pc2', data: msgEv.data });
              if (msgEv.data === 'ping-via-turn-1') {
                dc2.send('pong-via-turn-1');
              }
            };
          };
          dc1.onopen = () => {
            dc1.send('ping-via-turn-1');
            dc1.send('ping-via-turn-2');
          };
          dc1.onmessage = (msgEv) => {
            receivedMessages.push({ side: 'pc1', data: msgEv.data });
            if (msgEv.data === 'pong-via-turn-1') {
              clearTimeout(timer);
              resolve();
            }
          };
        });

        const connected = new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('ICE relay connection timeout: ' + pc1.connectionState + '/' + pc2.connectionState)), 20000);
          const check = () => {
            if (pc1.connectionState === 'connected' && pc2.connectionState === 'connected') {
              clearTimeout(timer);
              resolve();
            }
          };
          pc1.onconnectionstatechange = check;
          pc2.onconnectionstatechange = check;
        });

        const offer = await pc1.createOffer();
        await pc1.setLocalDescription(offer);
        await pc2.setRemoteDescription(offer);
        const answer = await pc2.createAnswer();
        await pc2.setLocalDescription(answer);
        await pc1.setRemoteDescription(answer);

        await Promise.all([connected, dcReady]);

        async function readStats(pc) {
          const stats = await pc.getStats();
          let selectedPair = null;
          let localCand = null;
          let remoteCand = null;
          const rtp = [];
          stats.forEach((report) => {
            if (report.type === 'candidate-pair' && (report.nominated || report.selected) && report.state === 'succeeded') {
              selectedPair = report;
            }
            if ((report.type === 'outbound-rtp' || report.type === 'inbound-rtp') && (report.kind === 'audio' || report.kind === 'video')) {
              rtp.push({
                type: report.type,
                kind: report.kind,
                bytesSent: report.bytesSent || 0,
                bytesReceived: report.bytesReceived || 0,
                packetsSent: report.packetsSent || 0,
                packetsReceived: report.packetsReceived || 0,
              });
            }
          });
          if (selectedPair) {
            localCand = stats.get(selectedPair.localCandidateId) || null;
            remoteCand = stats.get(selectedPair.remoteCandidateId) || null;
          }
          return {
            selectedPair: selectedPair ? {
              state: selectedPair.state,
              nominated: selectedPair.nominated,
              bytesSent: selectedPair.bytesSent || 0,
              bytesReceived: selectedPair.bytesReceived || 0,
            } : null,
            localCandidateType: localCand?.candidateType || null,
            localRelayProtocol: localCand?.relayProtocol || null,
            remoteCandidateType: remoteCand?.candidateType || null,
            rtp,
          };
        }

        const statsT0 = await readStats(pc1);
        await new Promise((r) => setTimeout(r, 1500));
        const statsT1 = await readStats(pc1);
        const statsPc2 = await readStats(pc2);

        stream.getTracks().forEach((t) => t.stop());
        pc1.close();
        pc2.close();

        return {
          candidateTypes,
          receivedMessages,
          remoteTrackKinds,
          statsT0,
          statsT1,
          statsPc2,
        };
      })()
    `;

    const evalRes = await cdp.call('Runtime.evaluate', {
      expression: evalScript,
      awaitPromise: true,
      returnByValue: true,
    });

    if (evalRes.exceptionDetails) {
      throw new Error(
        `Browser TURN verification failed: ${evalRes.exceptionDetails.text} ${evalRes.exceptionDetails.exception?.description || ''}`
      );
    }

    const result = evalRes.result.value;
    console.log(JSON.stringify(result, null, 2));

    const hasRelay1 = (result.candidateTypes.pc1.relay || 0) > 0;
    const hasRelay2 = (result.candidateTypes.pc2.relay || 0) > 0;
    const selectedRelay = result.statsT1.localCandidateType === 'relay' && result.statsT1.remoteCandidateType === 'relay';
    const bytesIncreased =
      result.statsT1.selectedPair &&
      result.statsT0.selectedPair &&
      result.statsT1.selectedPair.bytesSent > result.statsT0.selectedPair.bytesSent &&
      result.statsT1.selectedPair.bytesReceived > result.statsT0.selectedPair.bytesReceived;

    if (!hasRelay1 || !hasRelay2 || !selectedRelay || !bytesIncreased) {
      throw new Error('TURN relay verification assertions failed');
    }
  } finally {
    try {
      if (cdp) cdp.close();
    } catch {
      // ignore
    }
    try {
      chrome.kill();
      await new Promise((r) => setTimeout(r, 300));
    } catch {
      // ignore
    }
    server.close();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    } catch {
      // ignore Windows temp lock
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
