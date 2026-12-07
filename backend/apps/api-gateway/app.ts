import { config } from '../../packages/config';
import express, { Request, Response } from 'express';
import cors from 'cors';
import { clerkMiddleware } from '@clerk/express';
import routes from './routes';
import errorMiddleware from './middlewares/error.middleware';
import httpLoggerMiddleware from './middlewares/http-logger.middleware';

const app = express();

app.set('trust proxy', 1);

app.use(
  cors({
    origin: [config.FRONTEND_URL],
    credentials: true,
  }),
);

app.use(
  clerkMiddleware({
    secretKey: config.CLERK_SECRET_KEY,
    publishableKey: config.CLERK_PUBLISHABLE_KEY,
  }),
);

app.use(httpLoggerMiddleware);

app.use(routes);

app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl || req.url} not found`,
  });
});

app.use(errorMiddleware);

export default app;
