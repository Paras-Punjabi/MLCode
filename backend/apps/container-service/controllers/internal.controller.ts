import { Request, Response } from 'express';
import InternalContainerService from '../services/internal.service';
import { createLogger, serializeError } from '../../../packages/logger';
import { isValidSessionId } from '../utils/session-validation.utils';

const logger = createLogger('container-internal-controller');
const internalContainerService = new InternalContainerService();

export async function getAllPodsInternal(_req: Request, res: Response) {
  try {
    const data = await internalContainerService.getAllNotebookPods();
    res.status(200).json({
      success: true,
      data,
      message: 'All notebook pods',
    });
  } catch (err) {
    logger.error('Failed internal pods list fetch', {
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to list notebook pods',
    });
  }
}

export async function getPodDetailsInternal(req: Request, res: Response) {
  try {
    const { sessionId } = req.params;
    if (!isValidSessionId(sessionId)) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Invalid sessionId',
      });
    }

    const data = await internalContainerService.getNotebookPodDetails(sessionId);
    if (!data) {
      return res.status(404).json({
        success: false,
        data: null,
        message: 'Notebook pod not found',
      });
    }

    res.status(200).json({
      success: true,
      data,
      message: 'Notebook pod details',
    });
  } catch (err) {
    logger.error('Failed internal pod details fetch', {
      sessionId: req.params?.sessionId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to get notebook pod details',
    });
  }
}

export async function getSessionOwnerInternal(req: Request, res: Response) {
  try {
    const { sessionId } = req.params;
    if (!isValidSessionId(sessionId)) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Invalid sessionId',
      });
    }

    const meta = await internalContainerService.getSessionMeta(sessionId);
    res.status(200).json({
      success: true,
      data: meta,
      message: 'Session owner resolved',
    });
  } catch (err) {
    logger.error('Failed internal session owner lookup', {
      sessionId: req.params?.sessionId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to resolve session owner',
    });
  }
}

export async function stopPodInternal(req: Request, res: Response) {
  try {
    const { sessionId } = req.params;
    if (!isValidSessionId(sessionId)) {
      return res.status(400).json({
        success: false,
        data: null,
        message: 'Invalid sessionId',
      });
    }

    await internalContainerService.stopNotebookPod(sessionId);
    res.status(200).json({
      success: true,
      data: { sessionId },
      message: `Notebook session ${sessionId} terminated`,
    });
  } catch (err) {
    logger.error('Failed internal pod termination', {
      sessionId: req.params?.sessionId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to terminate notebook pod',
    });
  }
}

export async function getClusterAnalyticsInternal(
  _req: Request,
  res: Response,
) {
  try {
    const data = await internalContainerService.getClusterAnalytics();
    res.status(200).json({
      success: true,
      data,
      message: 'Cluster analytics',
    });
  } catch (err) {
    logger.error('Failed internal cluster analytics fetch', {
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to fetch cluster analytics',
    });
  }
}

export async function getClusterNodesMetricsInternal(
  req: Request,
  res: Response,
) {
  try {
    const pods = Array.isArray(req.body?.pods) ? req.body.pods : [];
    const data = await internalContainerService.getClusterNodesMetrics(pods);
    res.status(200).json({
      success: true,
      data,
      message: 'Cluster node metrics',
    });
  } catch (err) {
    logger.error('Failed internal cluster nodes metrics fetch', {
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      data: null,
      message: 'Failed to fetch cluster node metrics',
    });
  }
}
