import { Router } from 'express';
import { requireInternalSecret } from '../../../packages/common';
import { config } from '../../../packages/config';
import internalRouter from './internal.route';
import submissionRouter from './submission.route';

const router = Router();

router.use(
  '/internal',
  requireInternalSecret(config.INTERNAL_SERVICE_SECRET),
  internalRouter,
);
router.use('/', submissionRouter);

export default router;
