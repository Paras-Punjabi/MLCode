import crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';

export const INTERNAL_SECRET_HEADER = 'x-internal-secret';

function safeEqualSecret(provided: string, expected: string): boolean {
  const providedDigest = crypto.createHash('sha256').update(provided).digest();
  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

export function requireInternalSecret(expectedSecret: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!expectedSecret) {
      return res.status(503).json({
        success: false,
        data: null,
        message: 'Internal service authentication is not configured',
      });
    }

    const headerValue = req.headers[INTERNAL_SECRET_HEADER];
    const provided =
      typeof headerValue === 'string' ? headerValue.trim() : '';

    if (!provided || !safeEqualSecret(provided, expectedSecret)) {
      return res.status(403).json({
        success: false,
        data: null,
        message: 'Forbidden: invalid internal service credentials',
      });
    }

    return next();
  };
}
