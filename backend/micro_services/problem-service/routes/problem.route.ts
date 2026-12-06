import { Router, Request, Response } from 'express';
import {
  getProblemBySlug,
  getProblems,
} from '../controllers/problem.controller';

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  res
    .status(200)
    .json({ success: true, message: 'Problem Service is Healthy' });
});

router.get('/', getProblems);

router.get('/:problem_slug', getProblemBySlug);

export default router;
