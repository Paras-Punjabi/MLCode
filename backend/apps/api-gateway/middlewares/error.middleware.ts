import { ApiError } from '../../../packages/common';
import { NextFunction, Request, Response } from 'express';
import { createLogger, serializeError } from '../../../packages/logger';

const logger = createLogger('api-gateway-service');

const errorMiddleware = (
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
) => {
  const baseMeta = {
    method: req.method,
    path: req.originalUrl || req.url,
    ip: req.ip || req.socket?.remoteAddress,
    ...(req.userId ? { userId: req.userId } : {}),
    error: serializeError(err),
  };

  if (err instanceof ApiError) {
    const level = err.statusCode >= 500 ? 'error' : 'warn';
    logger.log(level, `API error: ${err.message}`, {
      ...baseMeta,
      statusCode: err.statusCode,
      errorSource: err.errorSource,
    });
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      cause: err.errorSource,
    });
  } else {
    logger.error(`Unhandled request error: ${err.message}`, baseMeta);
    res.status(500).json({
      success: false,
      message: 'Internal Server Error',
    });
  }
};

export default errorMiddleware;
