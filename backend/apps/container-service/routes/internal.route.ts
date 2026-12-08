import { Router } from 'express';
import {
  getAllPodsInternal,
  getClusterAnalyticsInternal,
  getClusterNodesMetricsInternal,
  getPodDetailsInternal,
  getSessionOwnerInternal,
  stopPodInternal,
} from '../controllers/internal.controller';

const router = Router();

router.get('/containers/pods', getAllPodsInternal);
router.get('/containers/pods/:sessionId', getPodDetailsInternal);
router.get('/containers/pods/:sessionId/owner', getSessionOwnerInternal);
router.delete('/containers/pods/:sessionId', stopPodInternal);
router.get('/containers/cluster/analytics', getClusterAnalyticsInternal);
router.post('/containers/cluster/nodes-metrics', getClusterNodesMetricsInternal);

export default router;
