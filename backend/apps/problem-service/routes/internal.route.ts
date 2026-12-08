import { Router } from 'express';
import multer from 'multer';
import {
  createProblemInternal,
  getProblemLevelCountsInternal,
  updateProblemInternal,
} from '../controllers/internal.controller';

const multerMemoryStorage = multer({ storage: multer.memoryStorage() });
const router = Router();

router.post('/problems', multerMemoryStorage.any(), createProblemInternal);
router.put('/problems', multerMemoryStorage.any(), updateProblemInternal);
router.get('/problems/analytics/counts', getProblemLevelCountsInternal);

export default router;
