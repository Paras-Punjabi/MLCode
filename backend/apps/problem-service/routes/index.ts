import { Router } from 'express';
import { requireInternalSecret } from '../../../packages/common';
import { config } from '../../../packages/config';
import internalRouter from './internal.route';
import problemRouter from './problem.route';

const router = Router();

router.use(
  '/internal',
  requireInternalSecret(config.INTERNAL_SERVICE_SECRET),
  internalRouter,
);
router.use('/', problemRouter);

export default router;
