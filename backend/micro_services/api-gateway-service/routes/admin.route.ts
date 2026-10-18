import { Router } from 'express';
import {
  createProblem,
  getOverview,
  updateProblem,
} from '../controllers/admin.controller';
import multer from 'multer';

const multerMemoryStorage = multer({ storage: multer.memoryStorage() });

const router = Router();

router.post('/problem', multerMemoryStorage.any(), createProblem);

router.put('/problem', multerMemoryStorage.any(), updateProblem);

router.get('/overview', getOverview);

export default router;
