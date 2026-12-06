import { DrizzleQueryError } from 'drizzle-orm';
import { Request, Response } from 'express';
import ProblemService from '../services/problem.service';
import { createLogger, serializeError } from '../../configs/logger.config';
import {
  isValidProblemSlugParam,
  parsePaginationQuery,
} from '../utils/pagination.utils';

const logger = createLogger('problem-controller');
const problemService = new ProblemService();

export async function getProblems(req: Request, res: Response) {
  try {
    const { page, limit } = parsePaginationQuery(
      req.query as Record<string, unknown>,
    );

    const { data, totalProblems, totalPages } = await problemService.getProblems(
      page,
      limit,
    );

    res.status(200).json({
      success: true,
      data,
      message: 'All Problems Data',
      pagination: {
        total_items: totalProblems,
        current_page: page,
        items_per_page: limit,
        total_pages: totalPages,
        next_page_link:
          page + 1 <= totalPages
            ? req.baseUrl + `?page=${page + 1}&limit=${limit}`
            : null,
        prev_page_link:
          page - 1 > 0
            ? req.baseUrl + `?page=${page - 1}&limit=${limit}`
            : null,
      },
    });
  } catch (err) {
    logger.error('Failed to fetch problems list', {
      query: req.query,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      message: 'Failed to fetch problems list',
    });
  }
}

export async function getProblemBySlug(req: Request, res: Response) {
  try {
    const problemSlug = req.params.problem_slug;
    if (!isValidProblemSlugParam(problemSlug)) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Invalid problem slug',
      });
    }

    const data = await problemService.getProblemBySlug(problemSlug.trim());
    if (data.length === 0) {
      return res.status(404).json({
        success: false,
        data: null,
        message: `Problem ${problemSlug} not found`,
      });
    }

    res.status(200).json({
      success: true,
      data: data[0],
      message: `Problem Data with problem_slug ${problemSlug}`,
    });
  } catch (err) {
    if (err instanceof DrizzleQueryError) {
      logger.warn('Invalid problem query parameter', {
        problemSlug: req.params.problem_slug,
        error: serializeError(err),
      });
      res.status(400).json({
        success: false,
        message: 'Invalid problem slug query',
      });
    } else {
      logger.error('Failed to fetch problem by slug', {
        problemSlug: req.params.problem_slug,
        error: serializeError(err),
      });
      res.status(500).json({
        success: false,
        message: 'Failed to fetch problem details',
      });
    }
  }
}
