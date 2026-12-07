import { Router } from 'express';
import {
  createProblem,
  getAdminUserDetails,
  getAdminUsers,
  getAnalytics,
  getClusterAnalytics,
  getNotebookPodAnalytics,
  terminateNotebookPod,
  updateProblem,
} from '../controllers/admin.controller';
import multer from 'multer';

const multerMemoryStorage = multer({ storage: multer.memoryStorage() });

const router = Router();

router.post('/problem', multerMemoryStorage.any(), createProblem);

router.put('/problem', multerMemoryStorage.any(), updateProblem);

router.get('/analytics', getAnalytics);

router.get('/analytics/cluster', getClusterAnalytics);

router.get('/analytics/pod/:sessionId', getNotebookPodAnalytics);

router.delete('/analytics/pod/:sessionId', terminateNotebookPod);

router.get('/users', getAdminUsers);

router.get('/users/:userId', getAdminUserDetails);

export default router;
