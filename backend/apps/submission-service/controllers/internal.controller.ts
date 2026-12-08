import { Request, Response } from 'express';
import InternalSubmissionService from '../services/internal.service';
import { createLogger, serializeError } from '../../../packages/logger';

const logger = createLogger('submission-internal-controller');
const internalSubmissionService = new InternalSubmissionService();

export async function getSubmissionAnalyticsInternal(
  _req: Request,
  res: Response,
) {
  try {
    const data = await internalSubmissionService.getSubmissionAnalytics();
    res.status(200).json({
      success: true,
      data,
      message: 'Submission analytics',
    });
  } catch (err) {
    logger.error('Failed internal submission analytics fetch', {
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to fetch submission analytics',
    });
  }
}

export async function getAllUserStatsInternal(_req: Request, res: Response) {
  try {
    const data = await internalSubmissionService.getAllUserSubmissionStats();
    res.status(200).json({
      success: true,
      data,
      message: 'All user submission stats',
    });
  } catch (err) {
    logger.error('Failed internal user submission stats fetch', {
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to fetch user submission stats',
    });
  }
}

export async function getUserSubmissionsInternal(req: Request, res: Response) {
  try {
    const userId =
      typeof req.params.userId === 'string' ? req.params.userId.trim() : '';
    if (!userId) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Valid userId is required',
      });
    }

    const rawProblemSlug = req.query.problemSlug;
    const problemSlug =
      typeof rawProblemSlug === 'string' && rawProblemSlug.trim().length > 0
        ? rawProblemSlug.trim()
        : undefined;

    const data = await internalSubmissionService.getUserSubmissions(
      userId,
      problemSlug,
    );
    res.status(200).json({
      success: true,
      data,
      message: 'User submissions',
    });
  } catch (err) {
    logger.error('Failed internal user submissions fetch', {
      userId: req.params?.userId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to fetch user submissions',
    });
  }
}

export async function getUserPublicStatsInternal(req: Request, res: Response) {
  try {
    const userId =
      typeof req.params.userId === 'string' ? req.params.userId.trim() : '';
    if (!userId) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Valid userId is required',
      });
    }

    const data = await internalSubmissionService.getPublicProfileStats(userId);
    res.status(200).json({
      success: true,
      data,
      message: 'Public user submission stats',
    });
  } catch (err) {
    logger.error('Failed internal user public stats fetch', {
      userId: req.params?.userId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to fetch user public profile stats',
    });
  }
}
