import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api, apiService, apiRequest } from '../src/services/api.js';

describe('Task 8.1 — Modular Frontend API Client', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('exposes backward-compatible api and apiService facades', () => {
    expect(api).toBe(apiService);
    expect(typeof api.auth.login).toBe('function');
    expect(typeof api.skillExchanges.create).toBe('function');
    expect(typeof api.availability.getOverlap).toBe('function');
    expect(typeof api.progress.getSummary).toBe('function');
    expect(typeof api.trust.submitReport).toBe('function');
  });

  it('handles successful JSON requests and structured API errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: { id: 'u1' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const okRes = await apiRequest<{ id: string }>('/profile/me');
    expect(okRes).toEqual({ data: { id: 'u1' }, error: null, status: 200 });

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input' } }),
        { status: 400, headers: { 'content-type': 'application/json' } }
      )
    );

    const errRes = await apiRequest('/profile/me');
    expect(errRes).toEqual({ data: null, error: 'Invalid input', status: 400 });
  });

  it('coalesces concurrent 401 refresh requests into a single /auth/refresh call', async () => {
    let refreshCalls = 0;
    let firstPass = true;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/auth/refresh')) {
        refreshCalls += 1;
        await new Promise((r) => setTimeout(r, 20));
        firstPass = false;
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      }
      if (firstPass) {
        return new Response(JSON.stringify({ success: false, error: { message: 'Expired' } }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true, data: { ok: true } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    const [r1, r2, r3] = await Promise.all([
      apiRequest('/dashboard/summary'),
      apiRequest('/connections'),
      apiRequest('/sessions'),
    ]);

    expect(refreshCalls).toBe(1);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
  });

  it('preserves FormData without setting Content-Type: application/json and handles AbortController', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true, data: { id: 'res-1' } }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    );

    const fd = new FormData();
    fd.append('title', 'Notes');
    await apiRequest('/resources', { method: 'POST', body: fd });
    const headers = fetchSpy.mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers['Content-Type']).toBeUndefined();

    const controller = new AbortController();
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    const abortRes = await apiRequest('/discovery/partners', { signal: controller.signal });
    expect(abortRes).toEqual({ data: null, error: 'Request cancelled', status: 0 });
  });
});
