import { NextFunction, Request, Response, Router } from 'express';
import { authMiddleware, resolveUserRole } from '../middlewares/auth.middleware';
import {
  containerServiceProxyServer,
  problemServiceProxyServer,
  submissionServiceProxyServer,
} from '../services/proxy.service';

const router = Router();

function blockInternalRoutes(req: Request, res: Response, next: NextFunction) {
  const pathLower = req.path.toLowerCase();
  if (pathLower === '/internal' || pathLower.startsWith('/internal/')) {
    return res.status(403).json({
      success: false,
      data: null,
      message: 'Forbidden',
    });
  }
  return next();
}

router.use('/problems', blockInternalRoutes, (req: Request, res: Response) => {
  problemServiceProxyServer.web(req, res);
});

router.use(
  '/submissions',
  blockInternalRoutes,
  authMiddleware,
  (req: Request, res: Response) => {
    submissionServiceProxyServer.web(req, res);
  },
);

router.use(
  '/containers',
  blockInternalRoutes,
  authMiddleware,
  resolveUserRole,
  (req: Request, res: Response) => {
    containerServiceProxyServer.web(req, res);
  },
);

export default router;
