import { describe, it, expect, vi, afterEach } from 'vitest';
import { validateEnvConfig, env } from '../src/config/env.js';
import {
  BrevoEmailService,
  parseEmailFrom,
  createEmailService,
} from '../src/services/email.service.js';
import { logger } from '../src/utils/logger.js';

describe('Brevo Transactional Email Integration & Security Regression', () => {
  const baseProdEnv = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/skillswap',
    JWT_ACCESS_SECRET: 'a'.repeat(40),
    JWT_REFRESH_SECRET: 'b'.repeat(40),
    COOKIE_SECRET: 'c'.repeat(40),
    WEB_ORIGIN: 'https://skillswap.example.com',
    APP_BASE_URL: 'https://skillswap.example.com',
  };

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('1. Environment validation & sender parsing', () => {
    it('accepts EMAIL_PROVIDER=brevo without RESEND_API_KEY or SMTP credentials', () => {
      const res = validateEnvConfig({
        ...baseProdEnv,
        EMAIL_PROVIDER: 'brevo',
        BREVO_API_KEY: 'xkeysib-synthetic-test-key',
        EMAIL_FROM: 'SkillSwap <verified.sender@gmail.com>',
      });
      expect(res.success).toBe(true);
    });

    it('rejects EMAIL_PROVIDER=brevo when BREVO_API_KEY or verified EMAIL_FROM is missing', () => {
      const missingKey = validateEnvConfig({
        ...baseProdEnv,
        EMAIL_PROVIDER: 'brevo',
        EMAIL_FROM: 'SkillSwap <verified.sender@gmail.com>',
      });
      expect(missingKey.success).toBe(false);
      if (!missingKey.success) {
        expect(missingKey.error.issues.map((i) => i.path.join('.'))).toContain('BREVO_API_KEY');
      }

      const placeholderFrom = validateEnvConfig({
        ...baseProdEnv,
        EMAIL_PROVIDER: 'brevo',
        BREVO_API_KEY: 'xkeysib-synthetic-test-key',
        EMAIL_FROM: 'SkillSwap <noreply@skillswap.local>',
      });
      expect(placeholderFrom.success).toBe(false);
      if (!placeholderFrom.success) {
        expect(placeholderFrom.error.issues.map((i) => i.path.join('.'))).toContain('EMAIL_FROM');
      }
    });

    it('preserves Resend and SMTP validation compatibility', () => {
      expect(
        validateEnvConfig({
          ...baseProdEnv,
          EMAIL_PROVIDER: 'resend',
          RESEND_API_KEY: 're_synthetic_key',
        }).success
      ).toBe(true);

      expect(
        validateEnvConfig({
          ...baseProdEnv,
          EMAIL_PROVIDER: 'smtp',
          SMTP_USER: 'smtp-user',
          SMTP_PASS: 'smtp-pass',
        }).success
      ).toBe(true);
    });

    it('parses quoted, unquoted, and bare EMAIL_FROM values safely', () => {
      expect(parseEmailFrom('"SkillSwap <verified@gmail.com>"')).toEqual({
        name: 'SkillSwap',
        email: 'verified@gmail.com',
      });
      expect(parseEmailFrom('SkillSwap Team <verified@gmail.com>')).toEqual({
        name: 'SkillSwap Team',
        email: 'verified@gmail.com',
      });
      expect(parseEmailFrom('verified@gmail.com')).toEqual({
        name: 'SkillSwap',
        email: 'verified@gmail.com',
      });
      expect(() => parseEmailFrom('not-an-email')).toThrow(/valid sender email/i);
    });

    it('selects BrevoEmailService when NODE_ENV is non-test and EMAIL_PROVIDER=brevo', () => {
      const origNodeEnv = env.NODE_ENV;
      const origProvider = env.EMAIL_PROVIDER;
      const origKey = env.BREVO_API_KEY;
      const origFrom = env.EMAIL_FROM;
      try {
        (env as { NODE_ENV: string }).NODE_ENV = 'production';
        (env as { EMAIL_PROVIDER: string }).EMAIL_PROVIDER = 'brevo';
        (env as { BREVO_API_KEY?: string }).BREVO_API_KEY = 'xkeysib-synthetic';
        (env as { EMAIL_FROM: string }).EMAIL_FROM = 'SkillSwap <verified@gmail.com>';

        const svc = createEmailService();
        expect(svc).toBeInstanceOf(BrevoEmailService);
      } finally {
        (env as { NODE_ENV: string }).NODE_ENV = origNodeEnv;
        (env as { EMAIL_PROVIDER: string }).EMAIL_PROVIDER = origProvider;
        (env as { BREVO_API_KEY?: string }).BREVO_API_KEY = origKey;
        (env as { EMAIL_FROM: string }).EMAIL_FROM = origFrom;
      }
    });
  });

  describe('2. Brevo REST API request, error handling & sanitized logging', () => {
    it('sends valid Brevo verification and password-reset payloads and returns true on 201', async () => {
      const fetchMock = vi.fn().mockImplementation(async () =>
        new Response(JSON.stringify({ messageId: '<20261223.msg@smtp-relay.mailin.fr>' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        })
      );
      const infoSpy = vi.spyOn(logger, 'info');

      const service = new BrevoEmailService({
        apiKey: 'xkeysib-super-secret-do-not-log',
        fromAddress: 'SkillSwap <verified@gmail.com>',
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const okVerify = await service.sendVerificationEmail(
        'student@example.edu',
        'verify-token-secret-123',
        'Ada Lovelace'
      );
      expect(okVerify).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://api.brevo.com/v3/smtp/email');
      expect(init.method).toBe('POST');
      expect((init.headers as Record<string, string>)['api-key']).toBe('xkeysib-super-secret-do-not-log');
      const body = JSON.parse(String(init.body));
      expect(body.sender).toEqual({ name: 'SkillSwap', email: 'verified@gmail.com' });
      expect(body.to).toEqual([{ email: 'student@example.edu' }]);
      expect(body.subject).toBe('Verify your email for SkillSwap');
      expect(body.htmlContent).toContain('SkillSwap');
      expect(body.htmlContent).toContain('verify-token-secret-123');

      const okReset = await service.sendPasswordResetEmail(
        'student@example.edu',
        'reset-token-secret-456',
        'Ada Lovelace'
      );
      expect(okReset).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Ensure logs never contain API key or tokens
      const loggedText = JSON.stringify(infoSpy.mock.calls);
      expect(loggedText).not.toContain('xkeysib-super-secret-do-not-log');
      expect(loggedText).not.toContain('verify-token-secret-123');
      expect(loggedText).not.toContain('reset-token-secret-456');
    });

    it.each([400, 401, 403, 429, 500, 503])(
      'returns false without retrying or falling back on HTTP %s',
      async (status) => {
        const fetchMock = vi.fn().mockResolvedValue(
          new Response(JSON.stringify({ code: 'error_code', message: 'sensitive detail' }), {
            status,
          })
        );
        const errSpy = vi.spyOn(logger, 'error');

        const service = new BrevoEmailService({
          apiKey: 'xkeysib-secret-never-log',
          fromAddress: 'SkillSwap <verified@gmail.com>',
          fetchImpl: fetchMock as unknown as typeof fetch,
        });

        const ok = await service.sendVerificationEmail('user@example.edu', 'tok-999', 'User');
        expect(ok).toBe(false);
        expect(fetchMock).toHaveBeenCalledTimes(1); // No blind retry

        const errText = JSON.stringify(errSpy.mock.calls);
        expect(errText).not.toContain('xkeysib-secret-never-log');
        expect(errText).not.toContain('tok-999');
      }
    );

    it('handles network failures and request timeouts safely without throwing', async () => {
      const netErrMock = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
      const netService = new BrevoEmailService({
        apiKey: 'xkeysib-secret',
        fromAddress: 'SkillSwap <verified@gmail.com>',
        fetchImpl: netErrMock as unknown as typeof fetch,
      });
      expect(await netService.sendPasswordResetEmail('user@example.edu', 'tok-net', 'User')).toBe(false);

      const timeoutMock = vi.fn((_url: string, init?: RequestInit) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }));
          });
        });
      });
      const timeoutService = new BrevoEmailService({
        apiKey: 'xkeysib-secret',
        fromAddress: 'SkillSwap <verified@gmail.com>',
        timeoutMs: 25,
        fetchImpl: timeoutMock as unknown as typeof fetch,
      });
      expect(await timeoutService.sendVerificationEmail('user@example.edu', 'tok-timeout', 'User')).toBe(false);
    });
  });
});
