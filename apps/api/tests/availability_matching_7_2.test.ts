import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { prisma } from '../src/config/prisma.js';
import { generateAccessToken } from '../src/utils/jwt.js';
import {
  computeAvailabilityOverlap,
  expandSlotsToUtcIntervals,
} from '../src/services/availability.service.js';

describe('Task 7.2 — Availability-Based Partner Matching', () => {
  const alice = {
    id: '11111111-1111-4111-8111-111111111201',
    email: 'alice72@college.edu',
    fullName: 'Alice Time',
    role: 'STUDENT',
    isEmailVerified: true,
    avatarUrl: null,
  };
  const bob = {
    id: '22222222-2222-4222-8222-222222222202',
    email: 'bob72@college.edu',
    fullName: 'Bob Time',
    role: 'STUDENT',
    isEmailVerified: true,
    avatarUrl: null,
  };

  const tokenAlice = generateAccessToken({ userId: alice.id, email: alice.email });

  beforeEach(() => {
    vi.restoreAllMocks();
    (vi.spyOn(prisma.user, 'findUnique') as any).mockImplementation(async ({ where }: any) => {
      if (where?.id === alice.id) return alice;
      if (where?.id === bob.id) return bob;
      return null;
    });
    vi.spyOn(prisma.userBlock, 'findFirst').mockResolvedValue(null);
  });

  it('rejects overlapping same-day windows and invalid timezones on PUT /api/availability/me', async () => {
    const overlapRes = await request(app)
      .put('/api/availability/me')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        timezone: 'UTC',
        preferredSessionMinutes: 60,
        slots: [
          { dayOfWeek: 1, startTime: '10:00', endTime: '12:00', isEnabled: true },
          { dayOfWeek: 1, startTime: '11:00', endTime: '13:00', isEnabled: true },
        ],
      });
    expect(overlapRes.status).toBe(400);

    const badTzRes = await request(app)
      .put('/api/availability/me')
      .set('Authorization', `Bearer ${tokenAlice}`)
      .send({
        timezone: 'Invalid/ZoneXYZ',
        preferredSessionMinutes: 60,
        slots: [{ dayOfWeek: 1, startTime: '10:00', endTime: '12:00', isEnabled: true }],
      });
    expect(badTzRes.status).toBe(400);
  });

  it('treats missing availability as UNKNOWN rather than NO_OVERLAP', async () => {
    vi.spyOn(prisma.userPreference, 'findUnique').mockResolvedValue(null);
    vi.spyOn(prisma.availabilitySlot, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.learningSession, 'findMany').mockResolvedValue([]);

    const result = await computeAvailabilityOverlap(alice.id, bob.id);
    expect(result.status).toBe('UNKNOWN');
    expect(result.commonWindowsCount).toBe(0);
  });

  it('handles midnight-crossing slots and DST transitions accurately', () => {
    // 2026-03-08 is US Spring Forward DST day (America/New_York shifts UTC-5 -> UTC-4 at 02:00 local)
    const nowMs = Date.UTC(2026, 2, 7, 12, 0, 0);
    const slots = [
      { dayOfWeek: 6, startTime: '22:00', endTime: '02:00', isEnabled: true }, // Saturday 22:00 -> Sunday 02:00
    ];
    const intervals = expandSlotsToUtcIntervals(slots, 'America/New_York', nowMs, 2);
    expect(intervals.length).toBeGreaterThanOrEqual(1);
    const durationHours = (intervals[0].endMs - intervals[0].startMs) / 3600000;
    expect(durationHours).toBe(4);
  });

  it('computes cross-timezone overlap and excludes conflicting confirmed sessions', async () => {
    // Fixed reference Monday 2026-01-05T00:00:00Z
    const nowMs = Date.UTC(2026, 0, 5, 0, 0, 0);

    // Alice in UTC: Monday 14:00 - 17:00 UTC
    // Bob in Asia/Kolkata (UTC+5:30): Monday 19:30 - 22:30 IST (= 14:00 - 17:00 UTC)
    (vi.spyOn(prisma.userPreference, 'findUnique') as any)
      .mockResolvedValueOnce({ timezone: 'UTC', preferredSessionMinutes: 60 })
      .mockResolvedValueOnce({ timezone: 'Asia/Kolkata', preferredSessionMinutes: 60 });

    (vi.spyOn(prisma.availabilitySlot, 'findMany') as any)
      .mockResolvedValueOnce([{ id: 's1', dayOfWeek: 1, startTime: '14:00', endTime: '17:00', isEnabled: true }])
      .mockResolvedValueOnce([{ id: 's2', dayOfWeek: 1, startTime: '19:30', endTime: '22:30', isEnabled: true }]);

    // Busy session from 15:00 - 16:00 UTC leaves two 60-min windows: 14:00-15:00 and 16:00-17:00
    vi.spyOn(prisma.learningSession, 'findMany').mockResolvedValue([
      {
        startTime: new Date(Date.UTC(2026, 0, 5, 15, 0, 0)),
        endTime: new Date(Date.UTC(2026, 0, 5, 16, 0, 0)),
      },
    ] as any);

    const overlap = await computeAvailabilityOverlap(alice.id, bob.id, {
      horizonDays: 3,
      minDurationMinutes: 60,
      nowMs,
    });

    expect(overlap.status).toBe('AVAILABLE');
    expect(overlap.commonWindowsCount).toBe(2);
    expect(overlap.suggestedSlots[0].durationMinutes).toBe(60);
    expect(overlap.suggestedSlots[1].durationMinutes).toBe(60);
  });

  it('rejects availability overlap check when users are blocked', async () => {
    vi.spyOn(prisma.userBlock, 'findFirst').mockResolvedValue({ id: 'blk-1' } as any);
    await expect(computeAvailabilityOverlap(alice.id, bob.id)).rejects.toThrow(/privacy settings/i);
  });
});
