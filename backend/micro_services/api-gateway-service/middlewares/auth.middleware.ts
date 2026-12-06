import { NextFunction, Request, Response } from 'express';
import { getAuth } from '@clerk/express';
import ApiError from '../../utils/error.utils';
import { createLogger } from '../../configs/logger.config';
import { setRequestUser } from '../../utils/request-context';
import { getClerkUserRole, isClerkUserAdmin } from '../utils/clerk.utils';

const logger = createLogger('api-gateway-auth');

export const authMiddleware = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const { isAuthenticated, userId, sessionClaims } = getAuth(req);

  if (isAuthenticated && userId) {
    req.userId = userId;
    req.isMLCodeUser = sessionClaims?.metadata?.isMLCodeUser;
    setRequestUser(userId);
    return next();
  }

  logger.warn('Unauthorized request rejected', {
    method: req.method,
    path: req.originalUrl || req.url,
    ip: req.ip || req.socket?.remoteAddress,
  });

  throw new ApiError({
    message: 'Session Expired',
    errorSource: 'Auth',
    statusCode: 401,
  });
};

export const resolveUserRole = async (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (req.userId) {
    const role = await getClerkUserRole(req.userId);
    if (role) {
      req.userRole = role;
      setRequestUser(req.userId, role);
    }
  }
  return next();
};

export const isAdmin = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  if (!req.userId) {
    throw new ApiError({
      message: 'Session Expired',
      errorSource: 'Auth',
      statusCode: 401,
    });
  }

  const admin = await isClerkUserAdmin(req.userId);
  req.isAdmin = admin;

  if (admin) {
    return next();
  }

  logger.warn('Admin access denied', {
    userId: req.userId,
    method: req.method,
    path: req.originalUrl || req.url,
  });

  throw new ApiError({
    message: 'Access Denied',
    errorSource: 'Auth',
    statusCode: 403,
  });
};
