import type { Request, Response, NextFunction } from 'express';
import { APP_NAME, APP_TAGLINE, APP_VERSION, HTTP_STATUS } from '@skillswap/shared';
import { getSystemHealth } from '../services/health.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function getHealth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const health = await getSystemHealth();
    if (health.status === 'degraded') {
      res.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json({
        success: false,
        data: health,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'Database connectivity check failed',
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }
    sendSuccess(res, health, HTTP_STATUS.OK, 'System health retrieved successfully');
  } catch (error) {
    next(error);
  }
}

export function getLiveness(
  _req: Request,
  res: Response
): void {
  sendSuccess(
    res,
    {
      status: 'ok',
      name: APP_NAME,
      tagline: APP_TAGLINE,
      version: APP_VERSION,
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    HTTP_STATUS.OK,
    'Service is live'
  );
}

export const getReadiness = getHealth;
