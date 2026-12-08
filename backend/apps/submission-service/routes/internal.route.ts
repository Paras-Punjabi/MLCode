import { Router } from 'express';
import {
  getAllUserStatsInternal,
  getSubmissionAnalyticsInternal,
  getUserPublicStatsInternal,
  getUserSubmissionsInternal,
} from '../controllers/internal.controller';

const router = Router();

router.get('/submissions/analytics', getSubmissionAnalyticsInternal);
router.get('/submissions/users/stats', getAllUserStatsInternal);
router.get('/submissions/users/:userId/public-stats', getUserPublicStatsInternal);
router.get('/submissions/users/:userId', getUserSubmissionsInternal);

export default router;
