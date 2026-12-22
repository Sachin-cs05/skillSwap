import type { Request, Response, NextFunction } from 'express';
import { HTTP_STATUS } from '@skillswap/shared';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  getMyAvailability,
  updateMyAvailability,
  computeAvailabilityOverlap,
} from '../services/availability.service.js';

export async function handleGetMyAvailability(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await getMyAvailability(req.user!.id);
    sendSuccess(res, data, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateMyAvailability(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await updateMyAvailability(req.user!.id, req.body);
    sendSuccess(res, data, HTTP_STATUS.OK, 'Availability updated');
  } catch (err) {
    next(err);
  }
}

export async function handleGetAvailabilityOverlap(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const targetUserId = req.params.targetUserId as string;
    const horizonDays = req.query.horizonDays ? Number(req.query.horizonDays) : 7;
    const minDurationMinutes = req.query.minDuration ? Number(req.query.minDuration) : undefined;
    const data = await computeAvailabilityOverlap(req.user!.id, targetUserId, {
      horizonDays: Number.isFinite(horizonDays) ? horizonDays : 7,
      minDurationMinutes: Number.isFinite(minDurationMinutes) ? minDurationMinutes : undefined,
    });
    sendSuccess(res, data, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
}
