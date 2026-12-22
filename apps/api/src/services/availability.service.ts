import { prisma } from '../config/prisma.js';
import { AppError } from '../middleware/errorHandler.js';
import { HTTP_STATUS } from '@skillswap/shared';
import type {
  AvailabilitySlotDto,
  UserAvailabilityDto,
  CommonTimeSlotDto,
  AvailabilityOverlapResult,
} from '@skillswap/shared';
import { checkBlockBetween } from './chat.service.js';

interface Interval {
  startMs: number;
  endMs: number;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Converts a local (year, month 1-12, day, hour, minute) in a given IANA timezone
 * into a UTC epoch millisecond timestamp, handling DST transitions accurately.
 */
function zonedDateTimeToUtcMs(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): number {
  const approxUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(approxUtc));

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value || 0);
  const zonedH = get('hour') === 24 ? 0 : get('hour');
  const asIfUtc = Date.UTC(get('year'), get('month') - 1, get('day'), zonedH, get('minute'), 0, 0);
  const offsetMs = asIfUtc - approxUtc;
  return approxUtc - offsetMs;
}

function getZonedYmd(utcMs: number, timeZone: string): { year: number; month: number; day: number; dayOfWeek: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(new Date(utcMs));
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    dayOfWeek: weekdayMap[get('weekday')] ?? new Date(utcMs).getUTCDay(),
  };
}

/**
 * Expands recurring weekly availability slots into concrete UTC [startMs, endMs) intervals
 * over the next `horizonDays` days, supporting midnight-crossing slots and timezones.
 */
export function expandSlotsToUtcIntervals(
  slots: AvailabilitySlotDto[],
  timeZone: string,
  nowMs: number,
  horizonDays: number
): Interval[] {
  const enabledSlots = slots.filter((s) => s.isEnabled);
  if (enabledSlots.length === 0) return [];

  const tz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  const raw: Interval[] = [];
  const horizonEndMs = nowMs + horizonDays * 24 * 60 * 60 * 1000;

  for (let offsetDays = 0; offsetDays <= horizonDays; offsetDays++) {
    const dayProbeMs = nowMs + offsetDays * 24 * 60 * 60 * 1000;
    const ymd = getZonedYmd(dayProbeMs, tz);

    for (const slot of enabledSlots) {
      if (slot.dayOfWeek !== ymd.dayOfWeek) continue;
      const startMin = parseMinutes(slot.startTime);
      const endMin = parseMinutes(slot.endTime);

      const startHour = Math.floor(startMin / 60);
      const startMinute = startMin % 60;
      const startUtc = zonedDateTimeToUtcMs(ymd.year, ymd.month, ymd.day, startHour, startMinute, tz);

      // Midnight-crossing: if endMin <= startMin, end is on the next calendar day
      const durationMin = endMin > startMin ? endMin - startMin : 24 * 60 - startMin + endMin;
      const endUtc = startUtc + durationMin * 60 * 1000;

      const clampedStart = Math.max(startUtc, nowMs);
      const clampedEnd = Math.min(endUtc, horizonEndMs);
      if (clampedEnd > clampedStart) {
        raw.push({ startMs: clampedStart, endMs: clampedEnd });
      }
    }
  }

  return mergeIntervals(raw);
}

export function mergeIntervals(intervals: Interval[]): Interval[] {
  if (intervals.length === 0) return [];
  const sorted = [...intervals].sort((a, b) => a.startMs - b.startMs);
  const merged: Interval[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    if (sorted[i].startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, sorted[i].endMs);
    } else {
      merged.push({ ...sorted[i] });
    }
  }
  return merged;
}

export function intersectIntervals(a: Interval[], b: Interval[]): Interval[] {
  const result: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    const startMs = Math.max(a[i].startMs, b[j].startMs);
    const endMs = Math.min(a[i].endMs, b[j].endMs);
    if (endMs > startMs) {
      result.push({ startMs, endMs });
    }
    if (a[i].endMs < b[j].endMs) i++;
    else j++;
  }
  return result;
}

export function subtractBusyIntervals(available: Interval[], busy: Interval[]): Interval[] {
  if (busy.length === 0) return available;
  const mergedBusy = mergeIntervals(busy);
  let current = [...available];
  for (const b of mergedBusy) {
    const next: Interval[] = [];
    for (const av of current) {
      if (b.endMs <= av.startMs || b.startMs >= av.endMs) {
        next.push(av);
      } else {
        if (b.startMs > av.startMs) {
          next.push({ startMs: av.startMs, endMs: b.startMs });
        }
        if (b.endMs < av.endMs) {
          next.push({ startMs: b.endMs, endMs: av.endMs });
        }
      }
    }
    current = next;
  }
  return current;
}

export async function getMyAvailability(userId: string): Promise<UserAvailabilityDto> {
  const [pref, slots] = await Promise.all([
    prisma.userPreference.findUnique({
      where: { userId },
      select: { timezone: true, preferredSessionMinutes: true },
    }),
    prisma.availabilitySlot.findMany({
      where: { userId },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    }),
  ]);

  return {
    timezone: pref?.timezone || 'UTC',
    preferredSessionMinutes: pref?.preferredSessionMinutes || 60,
    slots: slots.map((s) => ({
      id: s.id,
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      isEnabled: s.isEnabled,
    })),
  };
}

export async function updateMyAvailability(
  userId: string,
  input: { timezone: string; preferredSessionMinutes: number; slots: AvailabilitySlotDto[] }
): Promise<UserAvailabilityDto> {
  if (!isValidTimeZone(input.timezone)) {
    throw new AppError(`Invalid timezone: ${input.timezone}`, HTTP_STATUS.BAD_REQUEST);
  }

  // Validate same-day non-overlapping non-midnight-crossing windows
  const byDay = new Map<number, { startMin: number; endMin: number }[]>();
  for (const slot of input.slots) {
    if (!slot.isEnabled) continue;
    const startMin = parseMinutes(slot.startTime);
    const endMin = parseMinutes(slot.endTime);
    const effectiveEnd = endMin > startMin ? endMin : 24 * 60;
    const existing = byDay.get(slot.dayOfWeek) || [];
    for (const prev of existing) {
      if (startMin < prev.endMin && effectiveEnd > prev.startMin) {
        throw new AppError(
          `Overlapping availability windows on day ${slot.dayOfWeek}`,
          HTTP_STATUS.BAD_REQUEST
        );
      }
    }
    existing.push({ startMin, endMin: effectiveEnd });
    byDay.set(slot.dayOfWeek, existing);
  }

  await prisma.$transaction(async (tx) => {
    await tx.userPreference.upsert({
      where: { userId },
      update: {
        timezone: input.timezone,
        preferredSessionMinutes: input.preferredSessionMinutes,
      },
      create: {
        userId,
        timezone: input.timezone,
        preferredSessionMinutes: input.preferredSessionMinutes,
      },
    });

    await tx.availabilitySlot.deleteMany({ where: { userId } });
    if (input.slots.length > 0) {
      await tx.availabilitySlot.createMany({
        data: input.slots.map((s) => ({
          userId,
          dayOfWeek: s.dayOfWeek,
          startTime: s.startTime,
          endTime: s.endTime,
          isEnabled: s.isEnabled,
        })),
      });
    }
  });

  return getMyAvailability(userId);
}

/**
 * Batch-computes availability overlaps for multiple target users in O(1) database round-trips,
 * eliminating N+1 queries during partner discovery.
 */
export async function computeBatchAvailabilityOverlaps(
  currentUserId: string,
  targetUserIds: string[],
  options?: { horizonDays?: number; minDurationMinutes?: number; nowMs?: number }
): Promise<Map<string, AvailabilityOverlapResult>> {
  const results = new Map<string, AvailabilityOverlapResult>();
  if (targetUserIds.length === 0) return results;

  const horizonDays = Math.min(14, Math.max(1, options?.horizonDays ?? 7));
  const nowMs = options?.nowMs ?? Date.now();
  const horizonEndMs = nowMs + horizonDays * 24 * 60 * 60 * 1000;
  const allUserIds = Array.from(new Set([currentUserId, ...targetUserIds]));

  const [prefs, slots, busySessions] = await Promise.all([
    prisma.userPreference.findMany({
      where: { userId: { in: allUserIds } },
      select: { userId: true, timezone: true, preferredSessionMinutes: true },
    }),
    prisma.availabilitySlot.findMany({
      where: { userId: { in: allUserIds }, isEnabled: true },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    }),
    prisma.learningSession.findMany({
      where: {
        status: { in: ['ACCEPTED', 'PENDING'] },
        startTime: { lt: new Date(horizonEndMs) },
        endTime: { gt: new Date(nowMs) },
        OR: [
          { organizerId: { in: allUserIds } },
          {
            participants: {
              some: {
                userId: { in: allUserIds },
                status: { in: ['ACCEPTED', 'PENDING'] },
              },
            },
          },
        ],
      },
      select: {
        organizerId: true,
        startTime: true,
        endTime: true,
        participants: {
          where: { userId: { in: allUserIds }, status: { in: ['ACCEPTED', 'PENDING'] } },
          select: { userId: true },
        },
      },
    }),
  ]);

  const prefMap = new Map(prefs.map((p) => [p.userId, p]));
  const slotMap = new Map<string, AvailabilitySlotDto[]>();
  for (const s of slots) {
    if (!slotMap.has(s.userId)) slotMap.set(s.userId, []);
    slotMap.get(s.userId)!.push({
      id: s.id,
      dayOfWeek: s.dayOfWeek,
      startTime: s.startTime,
      endTime: s.endTime,
      isEnabled: s.isEnabled,
    });
  }

  const busyMap = new Map<string, Interval[]>();
  for (const sess of busySessions) {
    const iv: Interval = { startMs: sess.startTime.getTime(), endMs: sess.endTime.getTime() };
    if (!busyMap.has(sess.organizerId)) busyMap.set(sess.organizerId, []);
    busyMap.get(sess.organizerId)!.push(iv);
    for (const p of sess.participants) {
      if (!busyMap.has(p.userId)) busyMap.set(p.userId, []);
      busyMap.get(p.userId)!.push(iv);
    }
  }

  const myPref = prefMap.get(currentUserId);
  const myTimezone = myPref?.timezone || 'UTC';
  const myPreferredMin = myPref?.preferredSessionMinutes || 60;
  const myEnabled = slotMap.get(currentUserId) || [];

  if (myEnabled.length === 0) {
    for (const targetId of targetUserIds) {
      results.set(targetId, {
        status: 'UNKNOWN',
        commonWindowsCount: 0,
        summaryLabel: 'Availability not yet configured by both students',
        suggestedSlots: [],
      });
    }
    return results;
  }

  const myIntervals = expandSlotsToUtcIntervals(myEnabled, myTimezone, nowMs, horizonDays);
  const myBusy = busyMap.get(currentUserId) || [];

  for (const targetId of targetUserIds) {
    const targetEnabled = slotMap.get(targetId) || [];
    if (targetEnabled.length === 0) {
      results.set(targetId, {
        status: 'UNKNOWN',
        commonWindowsCount: 0,
        summaryLabel: 'Availability not yet configured by both students',
        suggestedSlots: [],
      });
      continue;
    }

    const targetPref = prefMap.get(targetId);
    const targetTz = targetPref?.timezone || 'UTC';
    const minDuration =
      options?.minDurationMinutes ??
      Math.max(myPreferredMin, targetPref?.preferredSessionMinutes || 60, 30);

    const targetIntervals = expandSlotsToUtcIntervals(targetEnabled, targetTz, nowMs, horizonDays);
    const overlap = intersectIntervals(myIntervals, targetIntervals);
    const combinedBusy = [...myBusy, ...(busyMap.get(targetId) || [])];
    const freeOverlap = subtractBusyIntervals(overlap, combinedBusy).filter(
      (iv) => iv.endMs - iv.startMs >= minDuration * 60 * 1000
    );

    if (freeOverlap.length === 0) {
      results.set(targetId, {
        status: 'NO_OVERLAP',
        commonWindowsCount: 0,
        summaryLabel: `No common ${minDuration}+ min windows in the next ${horizonDays} days`,
        suggestedSlots: [],
      });
      continue;
    }

    const suggestedSlots: CommonTimeSlotDto[] = freeOverlap.slice(0, 8).map((iv) => ({
      startTime: new Date(iv.startMs).toISOString(),
      endTime: new Date(iv.endMs).toISOString(),
      durationMinutes: Math.floor((iv.endMs - iv.startMs) / 60000),
      dayLabel: new Intl.DateTimeFormat('en-US', {
        timeZone: myTimezone,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }).format(new Date(iv.startMs)),
    }));

    const count = freeOverlap.length;
    results.set(targetId, {
      status: 'AVAILABLE',
      commonWindowsCount: count,
      summaryLabel: `${count} common availability window${count === 1 ? '' : 's'} this week`,
      suggestedSlots,
    });
  }

  return results;
}

export async function computeAvailabilityOverlap(
  currentUserId: string,
  targetUserId: string,
  options?: { horizonDays?: number; minDurationMinutes?: number; nowMs?: number }
): Promise<AvailabilityOverlapResult> {
  if (currentUserId !== targetUserId && (await checkBlockBetween(currentUserId, targetUserId))) {
    throw new AppError('Availability is restricted due to privacy settings', HTTP_STATUS.FORBIDDEN);
  }

  const horizonDays = Math.min(14, Math.max(1, options?.horizonDays ?? 7));
  const nowMs = options?.nowMs ?? Date.now();
  const horizonEndMs = nowMs + horizonDays * 24 * 60 * 60 * 1000;

  const [myAvail, targetAvail, busySessions] = await Promise.all([
    getMyAvailability(currentUserId),
    getMyAvailability(targetUserId),
    prisma.learningSession.findMany({
      where: {
        status: { in: ['ACCEPTED', 'PENDING'] },
        startTime: { lt: new Date(horizonEndMs) },
        endTime: { gt: new Date(nowMs) },
        OR: [
          { organizerId: { in: [currentUserId, targetUserId] } },
          {
            participants: {
              some: {
                userId: { in: [currentUserId, targetUserId] },
                status: { in: ['ACCEPTED', 'PENDING'] },
              },
            },
          },
        ],
      },
      select: { startTime: true, endTime: true },
    }),
  ]);

  const myEnabled = myAvail.slots.filter((s) => s.isEnabled);
  const targetEnabled = targetAvail.slots.filter((s) => s.isEnabled);

  if (myEnabled.length === 0 || targetEnabled.length === 0) {
    return {
      status: 'UNKNOWN',
      commonWindowsCount: 0,
      summaryLabel: 'Availability not yet configured by both students',
      suggestedSlots: [],
    };
  }

  const minDuration =
    options?.minDurationMinutes ??
    Math.max(myAvail.preferredSessionMinutes, targetAvail.preferredSessionMinutes, 30);

  const myIntervals = expandSlotsToUtcIntervals(myEnabled, myAvail.timezone, nowMs, horizonDays);
  const targetIntervals = expandSlotsToUtcIntervals(targetEnabled, targetAvail.timezone, nowMs, horizonDays);
  const overlap = intersectIntervals(myIntervals, targetIntervals);

  const busyIntervals: Interval[] = busySessions.map((s) => ({
    startMs: s.startTime.getTime(),
    endMs: s.endTime.getTime(),
  }));

  const freeOverlap = subtractBusyIntervals(overlap, busyIntervals).filter(
    (iv) => iv.endMs - iv.startMs >= minDuration * 60 * 1000
  );

  if (freeOverlap.length === 0) {
    return {
      status: 'NO_OVERLAP',
      commonWindowsCount: 0,
      summaryLabel: `No common ${minDuration}+ min windows in the next ${horizonDays} days`,
      suggestedSlots: [],
    };
  }

  const suggestedSlots: CommonTimeSlotDto[] = freeOverlap.slice(0, 8).map((iv) => {
    const durationMinutes = Math.floor((iv.endMs - iv.startMs) / 60000);
    const dayLabel = new Intl.DateTimeFormat('en-US', {
      timeZone: myAvail.timezone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(new Date(iv.startMs));
    return {
      startTime: new Date(iv.startMs).toISOString(),
      endTime: new Date(iv.endMs).toISOString(),
      durationMinutes,
      dayLabel,
    };
  });

  const count = freeOverlap.length;
  return {
    status: 'AVAILABLE',
    commonWindowsCount: count,
    summaryLabel: `${count} common availability window${count === 1 ? '' : 's'} this week`,
    suggestedSlots,
  };
}
