
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Load environment variables from root/local .env files in non-test environments.
// In test mode (NODE_ENV=test), skip loading root .env so automated tests remain
// isolated from local/staging/production database and third-party credentials.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
  dotenv.config(); // fallback to local cwd .env
} else {
  dotenv.config({ path: path.resolve(__dirname, '../../../../.env.test') });
}

const isTestEnv = process.env.NODE_ENV === 'test';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z.enum(['development', 'test', 'staging', 'production']).optional(),

  PORT: z
    .string()
    .default('5000')
    .transform((val) => {
      const parsed = Number.parseInt(val, 10);

      if (Number.isNaN(parsed) || parsed <= 0 || parsed > 65535) {
        throw new Error(`Invalid PORT value: ${val}`);
      }

      return parsed;
    }),

  WEB_ORIGIN: z.string().default('http://localhost:5173'),
  APP_BASE_URL: z.string().default('http://localhost:5173'),

  DATABASE_URL: isTestEnv
    ? z
        .string()
        .default('postgresql://postgres:postgres@localhost:5432/skillswap_test?schema=public')
    : z.string().min(1, 'DATABASE_URL environment variable is required'),

  // Authentication Secrets
  JWT_ACCESS_SECRET: z
    .string()
    .min(16, 'JWT_ACCESS_SECRET must be at least 16 characters')
    .default('skillswap_dev_jwt_access_secret_super_secure_32chars!'),

  JWT_REFRESH_SECRET: z
    .string()
    .min(16, 'JWT_REFRESH_SECRET must be at least 16 characters')
    .default('skillswap_dev_jwt_refresh_secret_super_secure_32chars!'),

  COOKIE_SECRET: z
    .string()
    .min(16, 'COOKIE_SECRET must be at least 16 characters')
    .default('skillswap_dev_cookie_signing_secret_super_secure!'),

  // Email Configuration
  EMAIL_PROVIDER: z
    .enum(['development', 'smtp', 'resend', 'brevo'])
    .default('development'),

  RESEND_API_KEY: z.string().optional(),
  BREVO_API_KEY: z.string().optional(),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),

  EMAIL_FROM: z
    .string()
    .default('SkillSwap <noreply@skillswap.local>'),

  // WebRTC STUN/TURN Configuration
  STUN_SERVERS: z
    .string()
    .default('stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302'),

  TURN_SERVER: z.string().optional(),
  TURN_USERNAME: z.string().optional(),
  TURN_CREDENTIAL: z.string().optional(),

  // Cloud Storage Configuration (Cloudflare R2 or Backblaze B2 - S3-compatible API)
  STORAGE_PROVIDER: z.enum(['local', 'r2', 'b2']).default('local'),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_PUBLIC_URL: z.string().optional(),
  B2_ENDPOINT: z.string().optional(),
  B2_REGION: z.string().optional(),
  B2_BUCKET_NAME: z.string().optional(),
  B2_ACCESS_KEY_ID: z.string().optional(),
  B2_SECRET_ACCESS_KEY: z.string().optional(),

  // Storage Background Reconciliation Worker & Migration
  STORAGE_RECONCILIATION_ENABLED: z
    .string()
    .default('true')
    .transform((val) => val === 'true' || val === '1'),

  STORAGE_RECONCILIATION_INTERVAL_MS: z
    .string()
    .default('60000')
    .transform((val) => {
      const parsed = Number.parseInt(val, 10);
      if (Number.isNaN(parsed) || parsed < 1000) {
        throw new Error('STORAGE_RECONCILIATION_INTERVAL_MS must be at least 1000ms');
      }
      return parsed;
    }),

  STORAGE_RECONCILIATION_PERSISTENT_DISK_PATH: z.string().optional(),
  LEGACY_UPLOADS_DIR: z.string().optional(),
  LOCAL_UPLOADS_DIR: z.string().optional(),
  ALLOW_LOCAL_HTTP_PRODUCTION: z
    .string()
    .default('false')
    .transform((val) => val === 'true' || val === '1'),

}).superRefine((data, ctx) => {

  // Production Secret & Origin Validation
  if (data.NODE_ENV === 'production') {
    const forbiddenPatterns = [
      'skillswap_dev',
      'local_docker',
      'replace_in_production',
      'change_me',
      'placeholder',
      'ci_test_',
    ];
    const secrets = [
      { name: 'JWT_ACCESS_SECRET', value: data.JWT_ACCESS_SECRET },
      { name: 'JWT_REFRESH_SECRET', value: data.JWT_REFRESH_SECRET },
      { name: 'COOKIE_SECRET', value: data.COOKIE_SECRET },
    ];

    for (const { name, value } of secrets) {
      const lower = value.toLowerCase();
      const hasForbidden = forbiddenPatterns.some((pat) => lower.includes(pat));
      if (value.length < 32 || hasForbidden) {
        ctx.addIssue({
          code: 'custom',
          message: `${name} must be a secure production secret (at least 32 characters and no dev/placeholder values) when NODE_ENV is production`,
          path: [name],
        });
      }
    }

    if (
      data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET ||
      data.JWT_ACCESS_SECRET === data.COOKIE_SECRET ||
      data.JWT_REFRESH_SECRET === data.COOKIE_SECRET
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, and COOKIE_SECRET must be distinct in production',
        path: ['JWT_ACCESS_SECRET'],
      });
    }

    if (!data.ALLOW_LOCAL_HTTP_PRODUCTION) {
      for (const originField of [
        { name: 'WEB_ORIGIN', value: data.WEB_ORIGIN },
        { name: 'APP_BASE_URL', value: data.APP_BASE_URL },
      ]) {
        const lower = originField.value.toLowerCase();
        if (lower.includes('localhost') || lower.includes('127.0.0.1') || lower.startsWith('http://')) {
          ctx.addIssue({
            code: 'custom',
            message: `${originField.name} must use HTTPS and cannot reference localhost/127.0.0.1 in production unless ALLOW_LOCAL_HTTP_PRODUCTION=true`,
            path: [originField.name],
          });
        }
      }
    }
  }

  // Resend API Key Validation
  if (data.EMAIL_PROVIDER === 'resend' && !data.RESEND_API_KEY?.trim()) {
    ctx.addIssue({
      code: 'custom',
      message: 'RESEND_API_KEY is required when EMAIL_PROVIDER is resend',
      path: ['RESEND_API_KEY'],
    });
  }

  // Brevo API Key & Verified Sender Validation
  if (data.EMAIL_PROVIDER === 'brevo') {
    if (!data.BREVO_API_KEY?.trim()) {
      ctx.addIssue({
        code: 'custom',
        message: 'BREVO_API_KEY is required when EMAIL_PROVIDER is brevo',
        path: ['BREVO_API_KEY'],
      });
    }

    const rawFrom = (data.EMAIL_FROM || '').trim().replace(/^["']|["']$/g, '');
    const angleMatch = rawFrom.match(/<([^>]+)>$/);
    const senderEmail = (angleMatch ? angleMatch[1] : rawFrom).trim();
    const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail);
    if (!isValidEmail || senderEmail.toLowerCase().endsWith('@skillswap.local')) {
      ctx.addIssue({
        code: 'custom',
        message: 'EMAIL_FROM must contain a valid verified sender email address when EMAIL_PROVIDER is brevo',
        path: ['EMAIL_FROM'],
      });
    }
  }

  // SMTP Configuration Validation
  if (
    data.EMAIL_PROVIDER === 'smtp' &&
    (!data.SMTP_USER || !data.SMTP_PASS)
  ) {
    ctx.addIssue({
      code: 'custom',
      message: 'SMTP_USER and SMTP_PASS are required when EMAIL_PROVIDER is smtp',
      path: ['SMTP_USER'],
    });
  }

  // Storage Provider & Cloudflare R2 Validation
  // Local storage is explicitly allowed in production for ephemeral platforms (e.g., Render)
  if (data.STORAGE_PROVIDER === 'r2') {
    const r2Fields = [
      { name: 'R2_ACCOUNT_ID', value: data.R2_ACCOUNT_ID },
      { name: 'R2_ACCESS_KEY_ID', value: data.R2_ACCESS_KEY_ID },
      { name: 'R2_SECRET_ACCESS_KEY', value: data.R2_SECRET_ACCESS_KEY },
      { name: 'R2_BUCKET_NAME', value: data.R2_BUCKET_NAME },
    ];

    for (const { name, value } of r2Fields) {
      if (!value || value.trim().length === 0) {
        ctx.addIssue({
          code: 'custom',
          message: `${name} is required when STORAGE_PROVIDER is r2`,
          path: [name],
        });
      }
    }
  }

  // Backblaze B2 Validation
  if (data.STORAGE_PROVIDER === 'b2') {
    const b2Fields = [
      { name: 'B2_ENDPOINT', value: data.B2_ENDPOINT },
      { name: 'B2_REGION', value: data.B2_REGION },
      { name: 'B2_BUCKET_NAME', value: data.B2_BUCKET_NAME },
      { name: 'B2_ACCESS_KEY_ID', value: data.B2_ACCESS_KEY_ID },
      { name: 'B2_SECRET_ACCESS_KEY', value: data.B2_SECRET_ACCESS_KEY },
    ];

    for (const { name, value } of b2Fields) {
      if (!value || value.trim().length === 0) {
        ctx.addIssue({
          code: 'custom',
          message: `${name} is required when STORAGE_PROVIDER is b2`,
          path: [name],
        });
      }
    }

    if (data.B2_ENDPOINT && data.B2_ENDPOINT.trim().length > 0) {
      try {
        const parsed = new URL(data.B2_ENDPOINT.trim());
        if (parsed.protocol !== 'https:') {
          ctx.addIssue({
            code: 'custom',
            message: 'B2_ENDPOINT must use HTTPS',
            path: ['B2_ENDPOINT'],
          });
        }
      } catch {
        ctx.addIssue({
          code: 'custom',
          message: 'B2_ENDPOINT must be a valid URL',
          path: ['B2_ENDPOINT'],
        });
      }
    }
  }

});

export function validateEnvConfig(rawEnv: Record<string, string | undefined>) {
  return envSchema.safeParse(rawEnv);
}

const parsedEnv = validateEnvConfig(process.env);

if (!parsedEnv.success) {
  console.error('❌ Invalid environment variables configuration:');

  for (const issue of parsedEnv.error.issues) {
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  }

  process.exit(1);
}

export const env = parsedEnv.data;
export type Env = z.infer<typeof envSchema>;

/**
 * Parses comma-separated allowed frontend origins from WEB_ORIGIN.
 */
export function getAllowedWebOrigins(webOrigin: string = env.WEB_ORIGIN): string[] {
  return webOrigin
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}
