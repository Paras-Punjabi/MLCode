import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { createLogger } from './logger.service';
import { requestContext } from '../common';

export function createHttpLogger(serviceName: string) {
  const logger = createLogger(serviceName);

  return (req: Request, res: Response, next: NextFunction) => {
    const incomingId = req.headers['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && incomingId.trim().length > 0
        ? incomingId.trim()
        : crypto.randomUUID();

    const headerUserId = req.headers['x-user-id'];
    const initialUserId =
      typeof headerUserId === 'string' && headerUserId.trim().length > 0
        ? headerUserId.trim()
        : undefined;

    const trackedReq = req as Request & {
      requestId?: string;
      userId?: string;
    };
    trackedReq.requestId = requestId;
    res.setHeader('x-request-id', requestId);

    const startTime = process.hrtime.bigint();

    requestContext.run({ requestId, userId: initialUserId }, () => {
      res.on('finish', () => {
        const durationMs =
          Math.round(
            (Number(process.hrtime.bigint() - startTime) / 1_000_000) * 100,
          ) / 100;

        const statusCode = res.statusCode;
        const level =
          statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'http';

        const meta = {
          method: req.method,
          path: req.originalUrl || req.url,
          statusCode,
          durationMs,
          ip: req.ip || req.socket?.remoteAddress,
          userAgent: req.headers['user-agent'],
          contentLength: res.getHeader('content-length'),
          ...(trackedReq.userId ? { userId: trackedReq.userId } : {}),
        };

        logger.log(
          level,
          `${req.method} ${req.originalUrl || req.url} ${statusCode} ${durationMs}ms`,
          meta,
        );
      });

      next();
    });
  };
}
