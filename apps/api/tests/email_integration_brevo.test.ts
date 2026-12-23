import { describe, it, expect } from 'vitest';
import { BrevoEmailService } from '../src/services/email.service.js';

const isProduction = process.env.NODE_ENV === 'production';
const isExplicitlyEnabled = process.env.BREVO_INTEGRATION_TESTS === 'true';
const testRecipient = (process.env.BREVO_TEST_RECIPIENT || '').trim();
const apiKey = (process.env.BREVO_API_KEY || '').trim();
const fromAddress = (process.env.EMAIL_FROM || '').trim();
const shouldRun =
  isExplicitlyEnabled &&
  Boolean(testRecipient) &&
  Boolean(apiKey) &&
  Boolean(fromAddress) &&
  !isProduction;

describe('Brevo Live Transactional Email Integration (Gated)', () => {
  if (isProduction) {
    it('strictly refuses to run live email tests in production environment', () => {
      expect(isProduction).toBe(true);
    });
    return;
  }

  if (!shouldRun) {
    it.skip('SKIPPED — BREVO LIVE TEST NOT ENABLED (Gated by BREVO_INTEGRATION_TESTS=true, BREVO_TEST_RECIPIENT, BREVO_API_KEY, EMAIL_FROM)', () => {
      console.log(
        '[BREVO_INTEGRATION_TESTS] Skipped live Brevo integration test. Zero real emails were sent.'
      );
    });
    return;
  }

  it('accepts a synthetic transactional email via BrevoEmailService and returns a messageId', async () => {
    const service = new BrevoEmailService({
      apiKey,
      fromAddress,
    });

    const result = await service.sendSyntheticTestEmail(testRecipient);
    expect(result.accepted).toBe(true);
    expect(result.messageId).toBeDefined();
    expect(result.messageId).not.toBe('unknown');
  });
});
