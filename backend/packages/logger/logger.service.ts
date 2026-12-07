import fs from 'fs';
import path from 'path';
import winston from 'winston';
import { config } from '../config';
import { getRequestContext } from '../common';

const { colorize, combine, errors, json, printf, timestamp } = winston.format;

function resolveLogsDir(): string {
  if (process.env.LOG_DIR) {
    return path.resolve(process.env.LOG_DIR);
  }
  const baseDir =
    path.basename(path.resolve(__dirname, '..', '..')) === 'dist'
      ? path.resolve(__dirname, '..', '..', '..')
      : path.resolve(__dirname, '..', '..');
  return path.join(baseDir, 'logs');
}

export const logsDir = resolveLogsDir();
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const isProduction =
  process.env.NODE_ENV === 'production' ||
  process.env.NODE_ENV === 'prod' ||
  config.DEVELOPMENT_MODE === 'production';

const effectiveLogLevel = process.env.LOG_LEVEL || 'http';

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|authorization|cookie|apikey|access_key|secret_key/i;

function redactValue(value: unknown, seen = new WeakSet()): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value instanceof Error) {
    return serializeError(value);
  }
  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactValue(item, seen));
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    sanitized[key] = SENSITIVE_KEY_PATTERN.test(key)
      ? '[REDACTED]'
      : redactValue(val, seen);
  }
  return sanitized;
}

export function serializeError(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    const errRecord = err as Error & {
      code?: string | number;
      statusCode?: number;
      errorSource?: string;
      cause?: unknown;
    };
    return {
      name: err.name,
      message: err.message,
      ...(errRecord.code !== undefined ? { code: errRecord.code } : {}),
      ...(errRecord.statusCode !== undefined
        ? { statusCode: errRecord.statusCode }
        : {}),
      ...(errRecord.errorSource !== undefined
        ? { errorSource: errRecord.errorSource }
        : {}),
      ...(err.stack ? { stack: err.stack } : {}),
      ...(errRecord.cause ? { cause: serializeError(errRecord.cause) } : {}),
    };
  }
  if (typeof err === 'object' && err !== null) {
    return redactValue(err) as Record<string, unknown>;
  }
  return { message: String(err) };
}

const contextAndRedactFormat = winston.format((info) => {
  const ctx = getRequestContext();
  if (ctx?.requestId && !info.requestId) {
    info.requestId = ctx.requestId;
  }
  if (ctx?.userId && !info.userId) {
    info.userId = ctx.userId;
  }

  for (const [key, val] of Object.entries(info)) {
    if (
      key === 'level' ||
      key === 'message' ||
      key === 'timestamp' ||
      key === 'service' ||
      key === 'stack'
    ) {
      continue;
    }
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      info[key] = '[REDACTED]';
    } else if (typeof val === 'object' && val !== null) {
      info[key] = redactValue(val);
    }
  }
  return info;
});

const consolePrettyFormat = combine(
  colorize({ all: true }),
  timestamp({ format: 'YYYY-MM-DD HH:mm:ss.SSS' }),
  errors({ stack: true }),
  printf((info) => {
    const {
      timestamp: ts,
      level,
      message,
      service,
      requestId,
      stack,
      ...rest
    } = info;
    const svc = service ? `[${service}]` : '';
    const reqTag =
      typeof requestId === 'string' && requestId.length > 0
        ? `[req:${requestId.slice(0, 8)}]`
        : '';
    const extraKeys = Object.keys(rest).filter(
      (k) => typeof k === 'string' && !k.startsWith('Symbol('),
    );
    const metaStr = extraKeys.length > 0 ? ` ${JSON.stringify(rest)}` : '';
    const stackStr = stack ? `\n${stack}` : '';
    return `[${ts}] ${level} ${svc}${reqTag ? ` ${reqTag}` : ''}: ${message}${metaStr}${stackStr}`;
  }),
);

const structuredFileFormat = combine(
  timestamp({ format: 'YYYY-MM-DDTHH:mm:ss.SSSZ' }),
  errors({ stack: true }),
  contextAndRedactFormat(),
  json(),
);

const consoleTransport = new winston.transports.Console({
  format: isProduction
    ? structuredFileFormat
    : combine(contextAndRedactFormat(), consolePrettyFormat),
});

const httpOnlyFilter = winston.format((info) => {
  return info.level === 'http' ? info : false;
});

const rootLogger = winston.createLogger({
  level: effectiveLogLevel,
  format: structuredFileFormat,
  transports: [
    consoleTransport,
    new winston.transports.File({
      filename: path.join(logsDir, 'combined.log'),
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: path.join(logsDir, 'http.log'),
      level: 'http',
      format: combine(httpOnlyFilter(), structuredFileFormat),
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
    }),
    new winston.transports.File({
      filename: path.join(logsDir, 'error.log'),
      level: 'error',
      maxsize: 10 * 1024 * 1024,
      maxFiles: 5,
    }),
  ],
  exceptionHandlers: [
    consoleTransport,
    new winston.transports.File({
      filename: path.join(logsDir, 'exceptions.log'),
    }),
  ],
  rejectionHandlers: [
    consoleTransport,
    new winston.transports.File({
      filename: path.join(logsDir, 'rejections.log'),
    }),
  ],
  exitOnError: false,
});

export function createLogger(service: string): winston.Logger {
  return rootLogger.child({ service });
}

export default rootLogger;
