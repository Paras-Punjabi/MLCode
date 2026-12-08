import { Request, Response } from 'express';
import InternalProblemService from '../services/internal.service';
import { createLogger, serializeError } from '../../../packages/logger';
import {
  uploadProblemFiles,
  validateProblemPayload,
} from '../utils/problem-upload.utils';

const logger = createLogger('problem-internal-controller');
const internalProblemService = new InternalProblemService();

export async function createProblemInternal(req: Request, res: Response) {
  try {
    const payload = validateProblemPayload(req.body ?? {});
    if (!payload) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Invalid problem fields provided',
      });
    }

    const { problemSlug, problemName, problemDesc, problemTags, problemLevel } =
      payload;

    const problem = await internalProblemService.insertProblem(
      problemSlug,
      problemName,
      problemDesc,
      problemTags,
      problemLevel,
    );

    const files = (req.files as Express.Multer.File[]) ?? [];
    const uploadedFilesCount = await uploadProblemFiles(problemSlug, files);

    logger.info('Internal problem created and assets uploaded', {
      problemSlug,
      problemLevel,
      fileCount: uploadedFilesCount,
    });

    res.status(201).json({
      success: true,
      data: { problem, uploadedFilesCount },
      message: 'Problem created',
    });
  } catch (err) {
    logger.error('Failed internal problem create', {
      problemSlug: req.body?.problemSlug,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Error while inserting problem',
    });
  }
}

export async function updateProblemInternal(req: Request, res: Response) {
  try {
    const payload = validateProblemPayload(req.body ?? {});
    if (!payload) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Invalid problem fields provided',
      });
    }

    const { problemSlug, problemName, problemDesc, problemTags, problemLevel } =
      payload;

    const problem = await internalProblemService.updateProblem(
      problemSlug,
      problemName,
      problemDesc,
      problemTags,
      problemLevel,
    );

    if (!problem || problem.length === 0) {
      return res.status(404).json({
        success: false,
        data: null,
        message: `Problem ${problemSlug} not found`,
      });
    }

    const files = (req.files as Express.Multer.File[]) ?? [];
    const uploadedFilesCount = await uploadProblemFiles(problemSlug, files);

    logger.info('Internal problem updated', {
      problemSlug,
      problemLevel,
      fileCount: uploadedFilesCount,
    });

    res.status(200).json({
      success: true,
      data: { problem, uploadedFilesCount },
      message: 'Problem updated',
    });
  } catch (err) {
    logger.error('Failed internal problem update', {
      problemSlug: req.body?.problemSlug,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Error while updating problem',
    });
  }
}

export async function getProblemLevelCountsInternal(
  _req: Request,
  res: Response,
) {
  try {
    const data = await internalProblemService.getProblemsCountByLevel();
    res.status(200).json({
      success: true,
      data,
      message: 'Problem counts by difficulty level',
    });
  } catch (err) {
    logger.error('Failed internal problem counts fetch', {
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to fetch problem counts',
    });
  }
}
