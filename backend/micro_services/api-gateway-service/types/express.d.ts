import { Request } from 'express';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      userId?: string;
      userRole?: string;
      isMLCodeUser?: true;
      isAdmin?: boolean;
    }
  }

  interface CustomJwtSessionClaims {
    metadata: {
      isMLCodeUser?: true;
    };
  }
}
