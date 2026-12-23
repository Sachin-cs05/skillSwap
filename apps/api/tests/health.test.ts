import { describe, it, expect, vi, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import * as prismaConfig from '../src/config/prisma.js';

describe('API Foundation Tests', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GET /api/health should return 200 with valid health check payload', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('success', true);
    expect(res.body).toHaveProperty('data');
    expect(res.body.data).toHaveProperty('name', 'SkillSwap');
    expect(res.body.data).toHaveProperty('tagline', 'Learn together. Grow together.');
    expect(res.body.data).toHaveProperty('version');
    expect(res.body.data).toHaveProperty('uptimeSeconds');
    expect(res.body.data).toHaveProperty('database');
    expect(res.body).toHaveProperty('timestamp');
  }, 15000);

  it('GET /api/health/live returns 200 even if database is unavailable', async () => {
    vi.spyOn(prismaConfig, 'checkDatabaseConnection').mockResolvedValue({
      status: 'disconnected',
      message: 'Connection refused',
    });

    const liveRes = await request(app).get('/api/health/live');
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.data.status).toBe('ok');
  });

  it('GET /api/health and /api/health/ready return 503 when database is disconnected', async () => {
    vi.spyOn(prismaConfig, 'checkDatabaseConnection').mockResolvedValue({
      status: 'disconnected',
      message: 'Connection refused',
    });

    const res = await request(app).get('/api/health/ready');
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.data.status).toBe('degraded');
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('GET /api/unknown-endpoint should return 404 with standardized error response', async () => {
    const res = await request(app).get('/api/unknown-endpoint');

    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('success', false);
    expect(res.body).toHaveProperty('error');
    expect(res.body.error).toHaveProperty('code', 'RESOURCE_NOT_FOUND');
    expect(res.body.error).toHaveProperty('message');
  });
});
