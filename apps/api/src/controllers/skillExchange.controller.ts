import type { Request, Response, NextFunction } from 'express';
import { HTTP_STATUS } from '@skillswap/shared';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  createSkillExchange,
  listUserExchanges,
  getSkillExchangeById,
  acceptSkillExchange,
  declineSkillExchange,
  counterProposeSkillExchange,
  cancelSkillExchange,
} from '../services/skillExchange.service.js';

export async function handleCreateSkillExchange(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exchange = await createSkillExchange(req.user!.id, req.body);
    sendSuccess(res, exchange, HTTP_STATUS.CREATED, 'Skill exchange proposal sent');
  } catch (err) {
    next(err);
  }
}

export async function handleListSkillExchanges(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exchanges = await listUserExchanges(req.user!.id);
    sendSuccess(res, exchanges, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
}

export async function handleGetSkillExchange(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exchange = await getSkillExchangeById(req.user!.id, req.params.exchangeId as string);
    sendSuccess(res, exchange, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
}

export async function handleAcceptSkillExchange(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exchange = await acceptSkillExchange(req.user!.id, req.params.exchangeId as string);
    sendSuccess(res, exchange, HTTP_STATUS.OK, 'Skill exchange accepted and session scheduled');
  } catch (err) {
    next(err);
  }
}

export async function handleDeclineSkillExchange(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exchange = await declineSkillExchange(req.user!.id, req.params.exchangeId as string);
    sendSuccess(res, exchange, HTTP_STATUS.OK, 'Skill exchange declined');
  } catch (err) {
    next(err);
  }
}

export async function handleCounterProposeSkillExchange(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exchange = await counterProposeSkillExchange(
      req.user!.id,
      req.params.exchangeId as string,
      req.body
    );
    sendSuccess(res, exchange, HTTP_STATUS.OK, 'Counter-proposal sent');
  } catch (err) {
    next(err);
  }
}

export async function handleCancelSkillExchange(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const exchange = await cancelSkillExchange(req.user!.id, req.params.exchangeId as string);
    sendSuccess(res, exchange, HTTP_STATUS.OK, 'Skill exchange cancelled');
  } catch (err) {
    next(err);
  }
}
