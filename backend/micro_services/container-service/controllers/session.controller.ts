import crypto from 'crypto';
import { Request, Response } from 'express';
import ContainerService from '../services/container.service';
import { createLogger, serializeError } from '../../configs/logger.config';
import {
  getMaxSessionsForRole,
  isProOrAdminRole,
  isValidProblemSlug,
  isValidSessionId,
  resolveRequestUserId,
  resolveRequestUserRole,
} from '../utils/session-validation.utils';

const logger = createLogger('container-controller');
const containerService = new ContainerService();

const MAX_SSE_POLLS = 150;
const SSE_POLL_INTERVAL_MS = 2000;
const TERMINAL_FAILURE_REASONS = new Set([
  'CrashLoopBackOff',
  'ImagePullBackOff',
  'ErrImagePull',
  'OOMKilled',
]);

export async function getCurrentSession(req: Request, res: Response) {
  try {
    const resolvedUser = resolveRequestUserId(req);
    if (!resolvedUser.ok) {
      return res.status(resolvedUser.statusCode).json({
        success: false,
        message: resolvedUser.message,
      });
    }

    const data = await containerService.getSession(resolvedUser.userId);
    res
      .status(200)
      .json({ success: true, data, message: 'User Current Session' });
  } catch (err) {
    logger.error('Failed to retrieve current sessions', {
      userId: req.body?.userId,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      message: 'Cannot Retrieve the current session',
    });
  }
}

export async function requestSession(req: Request, res: Response) {
  try {
    const resolvedUser = resolveRequestUserId(req);
    if (!resolvedUser.ok) {
      return res.status(resolvedUser.statusCode).json({
        success: false,
        message: resolvedUser.message,
      });
    }

    const { problemSlug } = req.body ?? {};
    if (!isValidProblemSlug(problemSlug)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing problemSlug',
      });
    }

    const userId = resolvedUser.userId;
    const userRole = resolveRequestUserRole(req);
    const maxSessions = getMaxSessionsForRole(userRole);
    const activeSessions = await containerService.getSession(userId);

    const existingForProblem = activeSessions.find(
      (item) => item.problemSlug === problemSlug,
    );
    if (existingForProblem) {
      return res.status(409).json({
        success: false,
        message: `A notebook session is already running for ${problemSlug}`,
        data: existingForProblem,
      });
    }

    if (activeSessions.length >= maxSessions) {
      const isPro = isProOrAdminRole(userRole);
      return res.status(403).json({
        success: false,
        message: isPro
          ? `Maximum limit of ${maxSessions} active notebook sessions reached. Stop an existing session to start another.`
          : `Members can only run ${maxSessions} active notebook session at a time. Upgrade to Pro to run multiple notebooks simultaneously.`,
      });
    }

    const sessionDetails = {
      sessionId: crypto.randomUUID(),
      userId,
      problemSlug,
    };

    await containerService.startNotebookPod(
      sessionDetails.sessionId,
      userId,
      problemSlug,
    );

    logger.info('Notebook session started', sessionDetails);
    res.status(201).json({
      success: true,
      message: `Session Started for ${problemSlug}`,
      data: sessionDetails,
    });
  } catch (err) {
    logger.error('Failed to request notebook session', {
      userId: req.body?.userId,
      problemSlug: req.body?.problemSlug,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      message: 'Cannot request a session',
    });
  }
}

export async function deleteSession(req: Request, res: Response) {
  try {
    const resolvedUser = resolveRequestUserId(req);
    if (!resolvedUser.ok) {
      return res.status(resolvedUser.statusCode).json({
        success: false,
        message: resolvedUser.message,
      });
    }

    const { problemSlug } = req.body ?? {};
    if (!isValidProblemSlug(problemSlug)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or missing problemSlug',
      });
    }

    const userId = resolvedUser.userId;
    const data = await containerService.getSession(userId);
    if (data.length == 0) {
      return res
        .status(404)
        .json({ success: false, message: 'Session does not exists' });
    }

    const sessionDetails = data.filter(
      (item) => item.problemSlug === problemSlug && item.userId === userId,
    );
    if (sessionDetails.length === 0) {
      return res
        .status(404)
        .json({ success: false, message: 'Session does not exists' });
    }

    await containerService.stopNotebookPod(sessionDetails[0].sessionId || '');
    logger.info('Notebook session stopped', {
      userId,
      problemSlug,
      sessionId: sessionDetails[0].sessionId,
    });
    res.status(202).json({
      success: true,
      message: `Session Stopped for ${problemSlug}`,
      data: sessionDetails,
    });
  } catch (err) {
    logger.error('Failed to delete notebook session', {
      userId: req.body?.userId,
      problemSlug: req.body?.problemSlug,
      error: serializeError(err),
    });
    res.status(500).json({
      success: false,
      message: 'Cannot delete the session',
    });
  }
}

export async function getPodStatus(req: Request, res: Response) {
  const { sessionId } = req.params;
  if (!isValidSessionId(sessionId)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid sessionId',
    });
  }

  let isClosed = false;

  try {
    const headerUserId = req.headers['x-user-id'];
    if (typeof headerUserId === 'string' && headerUserId.trim().length > 0) {
      const ownerId = await containerService.getSessionOwner(sessionId);
      if (ownerId && ownerId !== headerUserId.trim()) {
        logger.warn('Pod status SSE denied: non-owner access', {
          sessionId,
          requesterUserId: headerUserId.trim(),
        });
        return res.status(403).json({
          success: false,
          message: 'Forbidden',
        });
      }
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    req.on('close', () => {
      isClosed = true;
      if (!res.writableEnded) {
        res.end();
      }
    });

    for (let attempt = 0; attempt < MAX_SSE_POLLS && !isClosed; attempt++) {
      const data = await containerService.getNotebookPodStatus(sessionId);
      if (isClosed || res.writableEnded) break;

      if (data == null) {
        logger.warn('Pod status SSE: session not found', { sessionId });
        res.write(
          `data: ${JSON.stringify({ success: false, message: 'Cannot find session' })}\n\n`,
        );
        break;
      }

      res.write(
        `data: ${JSON.stringify({ success: true, message: 'Pod Status', data })}\n\n`,
      );

      if (data.currentStatus === 'Running') {
        logger.info('Pod status SSE: pod running', { sessionId });
        break;
      }

      if (
        data.currentStatus === 'Failed' ||
        (data.stateReason && TERMINAL_FAILURE_REASONS.has(data.stateReason))
      ) {
        logger.warn('Pod status SSE: terminal pod failure state', {
          sessionId,
          currentStatus: data.currentStatus,
          stateReason: data.stateReason,
        });
        break;
      }

      await new Promise((resolve) => setTimeout(resolve, SSE_POLL_INTERVAL_MS));
    }

    if (!res.writableEnded) {
      res.end();
    }
  } catch (err) {
    logger.error('Failed to stream pod status', {
      sessionId,
      error: serializeError(err),
    });
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: 'Cannot get Pod status',
      });
    } else if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({ success: false, message: 'Error checking pod status' })}\n\n`,
      );
      res.end();
    }
  }
}
