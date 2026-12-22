import { prisma } from '../config/prisma.js';
import { logger } from '../utils/logger.js';
import { createNotification } from './notification.service.js';

const REMINDER_INTERVALS_MINUTES = [60, 15]; // Reminders at 60 mins and 15 mins before start

let reminderTimer: NodeJS.Timeout | null = null;

export async function checkAndDispatchReminders(): Promise<{ dispatchedCount: number }> {
  const now = new Date();
  let dispatchedCount = 0;

  try {
    for (const minutesBefore of REMINDER_INTERVALS_MINUTES) {
      const windowStart = new Date(now.getTime() + (minutesBefore - 5) * 60 * 1000);
      const windowEnd = new Date(now.getTime() + (minutesBefore + 5) * 60 * 1000);

      // Find accepted upcoming sessions occurring around this reminder window
      const upcomingSessions = await prisma.learningSession.findMany({
        where: {
          status: 'ACCEPTED',
          startTime: {
            gte: windowStart,
            lte: windowEnd,
          },
        },
        include: {
          participants: {
            where: { status: 'ACCEPTED' },
            include: {
              user: { select: { id: true, fullName: true, email: true } },
            },
          },
        },
      });

      for (const session of upcomingSessions) {
        for (const participant of session.participants) {
          try {
            // Idempotency: Attempt to record the reminder in DB
            const alreadySent = await prisma.sessionReminder.findUnique({
              where: {
                sessionId_userId_minutesBefore: {
                  sessionId: session.id,
                  userId: participant.userId,
                  minutesBefore,
                },
              },
            });

            if (alreadySent) {
              continue;
            }

            // Create reminder record
            await prisma.sessionReminder.create({
              data: {
                sessionId: session.id,
                userId: participant.userId,
                minutesBefore,
              },
            });

            // Dispatch persistent notification
            await createNotification({
              userId: participant.userId,
              actorId: session.organizerId,
              type: 'SESSION_REMINDER',
              title: `Study Session in ${minutesBefore} minutes`,
              body: `"${session.title}" (${session.topic}) starts in ${minutesBefore} minutes. Get ready!`,
              data: {
                sessionId: session.id,
                startTime: session.startTime.toISOString(),
                mode: session.mode,
              },
            });

            dispatchedCount++;
          } catch (err: unknown) {
            logger.error(
              `Failed to send session reminder to user ${participant.userId} for session ${session.id}:`,
              err instanceof Error ? err.message : String(err)
            );
          }
        }
      }
    }
  } catch (err: unknown) {
    const errObj = err as { name?: string; message?: string; code?: string } | null;
    const isConnError =
      errObj?.name === 'PrismaClientInitializationError' ||
      errObj?.message?.includes("Can't reach database server") ||
      errObj?.code === 'P1001';

    if (isConnError) {
      logger.warn('⚠️ Session reminder scheduler: database is currently unreachable. Will retry on next interval.');
    } else {
      logger.error('Error during session reminder check:', errObj?.message || err);
    }
  }

  return { dispatchedCount };
}

export function startReminderScheduler(pollIntervalMs = 60000): void {
  if (reminderTimer) return;

  logger.info('⏰ Session Reminder Scheduler started (checking every 60s)');
  
  // Run initial check after a short delay to allow database handshake
  setTimeout(() => {
    checkAndDispatchReminders().catch((err) => {
      logger.warn(`Reminder check skipped: ${err?.message || 'Database unavailable'}`);
    });
  }, 5000);

  reminderTimer = setInterval(() => {
    checkAndDispatchReminders().catch((err) => {
      logger.warn(`Scheduled reminder check skipped: ${err?.message || 'Database unavailable'}`);
    });
  }, pollIntervalMs);
}

export function stopReminderScheduler(): void {
  if (reminderTimer) {
    clearInterval(reminderTimer);
    reminderTimer = null;
    logger.info('⏰ Session Reminder Scheduler stopped');
  }
}
