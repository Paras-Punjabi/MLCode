import { Request, Response } from 'express';
import SubmissionService from '../services/submission.service';
import { createLogger, serializeError } from '../../configs/logger.config';
import {
  isValidProblemSlug,
  resolveSubmissionUserId,
} from '../utils/submission-validation.utils';

const logger = createLogger('submission-controller');
const submissionService = new SubmissionService();

export async function getSubmissions(req: Request, res: Response) {
  try {
    const resolvedUser = resolveSubmissionUserId(req);
    if (!resolvedUser.ok) {
      return res.status(resolvedUser.statusCode).json({
        success: false,
        message: resolvedUser.message,
      });
    }

    const { problemSlug } = req.body ?? {};
    if (problemSlug !== undefined && !isValidProblemSlug(problemSlug)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid problemSlug',
      });
    }

    const data = await submissionService.getSubmissions(
      resolvedUser.userId,
      typeof problemSlug === 'string' ? problemSlug.trim() : undefined,
    );
    res.status(200).json({ success: true, data, message: 'All Submissions' });
  } catch (err) {
    logger.error('Failed to fetch submissions', {
      userId: req.body?.userId,
      problemSlug: req.body?.problemSlug,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      message: 'Failed to fetch submissions',
    });
  }
}

export async function pushSubmissionToKafka(req: Request, res: Response) {
  try {
    const resolvedUser = resolveSubmissionUserId(req);
    if (!resolvedUser.ok) {
      return res.status(resolvedUser.statusCode).json({
        success: false,
        message: resolvedUser.message,
      });
    }

    const { problemSlug } = req.body ?? {};
    if (!isValidProblemSlug(problemSlug)) {
      return res.status(400).json({
        success: false,
        message: 'Valid problemSlug is required',
      });
    }

    await submissionService.pushSubmissionToKafka(
      resolvedUser.userId,
      problemSlug.trim(),
    );
    logger.info('Submission request queued to Kafka', {
      userId: resolvedUser.userId,
      problemSlug: problemSlug.trim(),
    });
    res
      .status(200)
      .json({ success: true, message: 'Submission Request Queued' });
  } catch (err) {
    logger.error('Failed to queue submission request', {
      userId: req.body?.userId,
      problemSlug: req.body?.problemSlug,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      message: 'Failed to queue submission request',
    });
  }
}
