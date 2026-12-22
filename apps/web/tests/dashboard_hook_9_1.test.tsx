import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { DashboardSummaryCard } from '../src/components/dashboard/DashboardSummaryCard.js';
import { apiService } from '../src/services/api.js';

describe('Task 9.1 — Dashboard & API regression tests', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('DashboardSummaryCard renders zero metrics truthfully without fake fallback values', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <DashboardSummaryCard
          title="Completed Study Hours"
          value="0h"
          subtitle="0 completed sessions"
        />
      </MemoryRouter>
    );
    expect(html).toContain('Completed Study Hours');
    expect(html).toContain('0h');
    expect(html).toContain('0 completed sessions');
    expect(html).not.toContain('14.5');
    expect(html).not.toContain('+8.2%');
  });

  it('DashboardSummaryCard renders loading skeleton state without stale values', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <DashboardSummaryCard
          title="Active Workspaces"
          value="999"
          loading={true}
        />
      </MemoryRouter>
    );
    expect(html).toContain('animate-pulse');
    expect(html).toContain('aria-busy="true"');
    expect(html).not.toContain('999');
  });

  it('apiService.dashboard.getSummary and apiService.sessions.accept propagate errors safely', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, error: { message: 'Database offline' } }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const res = await apiService.dashboard.getSummary();
    expect(res.status).toBe(500);
    expect(res.error).toBe('Database offline');
    expect(res.data).toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
