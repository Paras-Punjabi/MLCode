import crypto from 'crypto';
import http from 'http';
import { Duplex } from 'stream';
import config from '../../configs/dotenv.config';
import { createLogger, serializeError } from '../../configs/logger.config';
import ContainerService from '../../container-service/services/container.service';
import { notebookProxyServer } from '../services/proxy.service';
import { isClerkUserAdmin, verifySession } from './clerk.utils';

const logger = createLogger('api-gateway-notebook-proxy');
const containerService = new ContainerService();

export function getNotebookTarget(sessionId: string): string {
  return config.DEVELOPMENT_MODE === 'local'
    ? 'http://127.0.0.1:8888'
    : `http://notebook-service-${sessionId}:8888`;
}

export function resolveRequestId(req: http.IncomingMessage): string {
  const incoming = req.headers['x-request-id'];
  return typeof incoming === 'string' && incoming.trim().length > 0
    ? incoming.trim()
    : crypto.randomUUID();
}

export function extractNotebookSessionId(url?: string): string | null {
  if (!url) return null;
  const match = url.match(/^\/notebook\/([^/?#]+)(?:\/|$|\?)/);
  return match?.[1] ?? null;
}

export async function authorizeNotebookAccess(
  sessionId: string,
  userId: string,
): Promise<{ allowed: boolean; statusCode: number; message: string }> {
  const ownerId = await containerService.getSessionOwner(sessionId);
  if (!ownerId) {
    return { allowed: false, statusCode: 404, message: 'Session Not Found' };
  }
  if (ownerId === userId) {
    return { allowed: true, statusCode: 200, message: 'Authorized' };
  }
  const admin = await isClerkUserAdmin(userId);
  if (admin) {
    return { allowed: true, statusCode: 200, message: 'Authorized (Admin)' };
  }
  return { allowed: false, statusCode: 403, message: 'Access Denied' };
}

export function sendJsonError(
  res: http.ServerResponse,
  statusCode: number,
  payload: Record<string, unknown>,
): void {
  if (res.headersSent || res.writableEnded) return;
  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

export async function resolveAuthorizedNotebookSession(
  req: http.IncomingMessage,
): Promise<
  | { ok: true; sessionId: string; userId: string; target: string }
  | { ok: false; statusCode: number; message: string; sessionId?: string }
> {
  const sessionId = extractNotebookSessionId(req.url);
  if (!sessionId) {
    return { ok: false, statusCode: 400, message: 'Invalid notebook session ID' };
  }

  const authResponse = await verifySession(req);
  if (!authResponse.success || !authResponse.userId) {
    return {
      ok: false,
      statusCode: authResponse.statusCode,
      message: authResponse.message,
      sessionId,
    };
  }

  const access = await authorizeNotebookAccess(sessionId, authResponse.userId);
  if (!access.allowed) {
    return {
      ok: false,
      statusCode: access.statusCode,
      message: access.message,
      sessionId,
    };
  }

  return {
    ok: true,
    sessionId,
    userId: authResponse.userId,
    target: getNotebookTarget(sessionId),
  };
}

export async function proxyNotebookHttpRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  startTime: bigint,
): Promise<void> {
  try {
    const resolved = await resolveAuthorizedNotebookSession(req);
    if (!resolved.ok) {
      logger.warn('Notebook proxy request rejected', {
        path: req.url,
        sessionId: resolved.sessionId,
        statusCode: resolved.statusCode,
        message: resolved.message,
      });
      sendJsonError(res, resolved.statusCode, {
        success: false,
        statusCode: resolved.statusCode,
        message: resolved.message,
      });
      return;
    }

    const { sessionId, userId, target } = resolved;

    res.on('finish', () => {
      const durationMs =
        Math.round(
          (Number(process.hrtime.bigint() - startTime) / 1_000_000) * 100,
        ) / 100;
      logger.http(`${req.method} ${req.url} ${res.statusCode} ${durationMs}ms`, {
        sessionId,
        userId,
        target,
        statusCode: res.statusCode,
        durationMs,
      });
    });

    notebookProxyServer.web(req, res, { target }, (err) => {
      logger.error('Notebook proxy request failed', {
        sessionId,
        userId,
        target,
        method: req.method,
        path: req.url,
        error: serializeError(err),
      });
      sendJsonError(res, 503, {
        success: false,
        statusCode: 503,
        session: null,
        message: 'Session Not Reachable',
      });
    });
  } catch (err) {
    logger.error('Unhandled notebook proxy error', {
      path: req.url,
      error: serializeError(err),
    });
    sendJsonError(res, 500, {
      success: false,
      statusCode: 500,
      message: 'Internal Server Error',
    });
  }
}

export async function proxyNotebookWsUpgrade(
  req: http.IncomingMessage,
  socket: Duplex,
  head: Buffer,
): Promise<void> {
  try {
    const resolved = await resolveAuthorizedNotebookSession(req);
    if (!resolved.ok) {
      logger.warn('Notebook WebSocket upgrade rejected', {
        path: req.url,
        sessionId: resolved.sessionId,
        statusCode: resolved.statusCode,
        message: resolved.message,
      });
      socket.destroy();
      return;
    }

    const { sessionId, userId, target } = resolved;

    logger.info('Notebook WebSocket upgrade initiated', {
      sessionId,
      userId,
      target,
      path: req.url,
    });

    notebookProxyServer.ws(req, socket, head, { target }, (err) => {
      logger.error('Notebook WebSocket proxy error', {
        sessionId,
        userId,
        target,
        path: req.url,
        error: serializeError(err),
      });
      socket.destroy();
    });
  } catch (err) {
    logger.error('Unhandled notebook WebSocket upgrade error', {
      path: req.url,
      error: serializeError(err),
    });
    socket.destroy();
  }
}
