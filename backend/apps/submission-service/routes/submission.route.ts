import { Router, Request, Response } from 'express';
import {
  getSubmissions,
  pushSubmissionToKafka,
} from '../controllers/submission.controller';

const router = Router();

router.post('/allSubmissions', getSubmissions);
router.post('/submitSubmission', pushSubmissionToKafka);
router.get('/health', (_req: Request, res: Response) => {
  res
    .status(200)
    .json({ success: true, message: 'Submission Service is Healthy' });
});

export default router;
