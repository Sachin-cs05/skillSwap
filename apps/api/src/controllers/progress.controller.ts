import type { Request, Response, NextFunction } from 'express';
import { HTTP_STATUS } from '@skillswap/shared';
import { sendSuccess } from '../utils/apiResponse.js';
import {
  getLearningProgressSummary,
  createMilestone,
  updateMilestone,
  deleteMilestone,
  getSessionOutcome,
  upsertSessionOutcome,
  getSessionFeedback,
  submitSessionFeedback,
} from '../services/progress.service.js';

export async function handleGetProgressSummary(req: Request, res: Response, next: NextFunction) {
  try {
    const summary = await getLearningProgressSummary(req.user!.id);
    sendSuccess(res, summary, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
}

export async function handleCreateMilestone(req: Request, res: Response, next: NextFunction) {
  try {
    const milestone = await createMilestone(req.user!.id, req.body);
    sendSuccess(res, milestone, HTTP_STATUS.CREATED, 'Milestone created');
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateMilestone(req: Request, res: Response, next: NextFunction) {
  try {
    const milestone = await updateMilestone(req.user!.id, req.params.milestoneId as string, req.body);
    sendSuccess(res, milestone, HTTP_STATUS.OK, 'Milestone updated');
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteMilestone(req: Request, res: Response, next: NextFunction) {
  try {
    await deleteMilestone(req.user!.id, req.params.milestoneId as string);
    sendSuccess(res, { deleted: true }, HTTP_STATUS.OK, 'Milestone deleted');
  } catch (err) {
    next(err);
  }
}

export async function handleGetSessionOutcome(req: Request, res: Response, next: NextFunction) {
  try {
    const outcome = await getSessionOutcome(req.user!.id, req.params.sessionId as string);
    sendSuccess(res, outcome, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
}

export async function handleUpsertSessionOutcome(req: Request, res: Response, next: NextFunction) {
  try {
    const outcome = await upsertSessionOutcome(req.user!.id, req.params.sessionId as string, req.body);
    sendSuccess(res, outcome, HTTP_STATUS.OK, 'Learning outcome saved');
  } catch (err) {
    next(err);
  }
}

export async function handleGetSessionFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    const feedback = await getSessionFeedback(req.user!.id, req.params.sessionId as string);
    sendSuccess(res, feedback, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
}

export async function handleSubmitSessionFeedback(req: Request, res: Response, next: NextFunction) {
  try {
    const feedback = await submitSessionFeedback(req.user!.id, req.params.sessionId as string, req.body);
    sendSuccess(res, feedback, HTTP_STATUS.CREATED, 'Feedback submitted');
  } catch (err) {
    next(err);
  }
}
