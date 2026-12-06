import express, { NextFunction, Request, Response } from 'express';
import router from './routes';
import { createHttpLogger } from '../utils/http-logger.middleware';
import { createLogger, serializeError } from '../configs/logger.config';

const logger = createLogger('submission-service');
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(createHttpLogger('submission-service'));

app.use('/', router);

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl || req.url} not found`,
  });
});

app.use((err: Error, req: Request, res: Response, _next: NextFunction) => {
  logger.error('Unhandled submission-service error', {
    method: req.method,
    path: req.originalUrl || req.url,
    error: serializeError(err),
  });
  if (!res.headersSent) {
    res.status(500).json({
      success: false,
      message: 'Internal Server Error',
    });
  }
});

export default app;
