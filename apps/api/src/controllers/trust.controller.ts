import type { Request, Response, NextFunction } from 'express';
import { HTTP_STATUS, type ReportStatus } from '@skillswap/shared';
import { sendSuccess } from '../utils/apiResponse.js';
import { clearAuthCookies } from '../utils/cookies.js';
import {
  submitReport,
  listMyReports,
  listModerationReports,
  updateModerationReport,
  getPrivacySettings,
  updatePrivacySettings,
  deleteMyAccount,
} from '../services/trust.service.js';

export async function handleSubmitReport(req: Request, res: Response, next: NextFunction) {
  try {
    const report = await submitReport(req.user!.id, req.body);
    sendSuccess(res, report, HTTP_STATUS.CREATED, 'Report submitted for review');
  } catch (err) {
    next(err);
  }
}

export async function handleListMyReports(req: Request, res: Response, next: NextFunction) {
  try {
    const reports = await listMyReports(req.user!.id);
    sendSuccess(res, reports, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
}

export async function handleListModerationReports(req: Request, res: Response, next: NextFunction) {
  try {
    const status = req.query.status as ReportStatus | undefined;
    const reports = await listModerationReports(req.user!.id, status);
    sendSuccess(res, reports, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateModerationReport(req: Request, res: Response, next: NextFunction) {
  try {
    const report = await updateModerationReport(
      req.user!.id,
      req.params.reportId as string,
      req.body
    );
    sendSuccess(res, report, HTTP_STATUS.OK, 'Report updated');
  } catch (err) {
    next(err);
  }
}

export async function handleGetPrivacySettings(req: Request, res: Response, next: NextFunction) {
  try {
    const settings = await getPrivacySettings(req.user!.id);
    sendSuccess(res, settings, HTTP_STATUS.OK);
  } catch (err) {
    next(err);
  }
}

export async function handleUpdatePrivacySettings(req: Request, res: Response, next: NextFunction) {
  try {
    const settings = await updatePrivacySettings(req.user!.id, req.body);
    sendSuccess(res, settings, HTTP_STATUS.OK, 'Privacy settings updated');
  } catch (err) {
    next(err);
  }
}

export async function handleDeleteMyAccount(req: Request, res: Response, next: NextFunction) {
  try {
    await deleteMyAccount(req.user!.id, req.body.password);
    clearAuthCookies(res);
    sendSuccess(res, { deleted: true }, HTTP_STATUS.OK, 'Your account has been permanently deleted');
  } catch (err) {
    next(err);
  }
}
