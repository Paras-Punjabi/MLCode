import { config } from '../config';
import { INTERNAL_SECRET_HEADER } from './internal-auth.middleware';
import { getRequestContext } from './request-context';

export type InternalServiceName =
  | 'problem-service'
  | 'submission-service'
  | 'container-service';

export class InternalServiceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'InternalServiceError';
    this.statusCode = statusCode;
  }
}

export interface InternalRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  timeoutMs?: number;
}

/**
 * Performs an authenticated internal service-to-service HTTP request with correlation context.
 */
export async function requestInternalService<T>(
  serviceName: InternalServiceName,
  path: string,
  options: InternalRequestOptions = {},
): Promise<T> {
  const baseUrl = config.SERVICES[serviceName]?.replace(/\/+$/, '');
  if (!baseUrl) {
    throw new InternalServiceError(
      `Service URL for ${serviceName} is not configured`,
      503,
    );
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;

  const headers = new Headers();
  headers.set(INTERNAL_SECRET_HEADER, config.INTERNAL_SERVICE_SECRET);

  const ctx = getRequestContext();
  if (ctx?.requestId) {
    headers.set('x-request-id', ctx.requestId);
  }
  if (ctx?.userId) {
    headers.set('x-user-id', ctx.userId);
  }

  let fetchBody: FormData | string | undefined;
  if (options.body instanceof FormData) {
    fetchBody = options.body;
  } else if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
    fetchBody = JSON.stringify(options.body);
  }

  const response = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: fetchBody,
    signal: AbortSignal.timeout(options.timeoutMs ?? 10000),
  });

  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    data?: T;
    message?: string;
  } | null;

  if (!response.ok || !payload || payload.success === false) {
    throw new InternalServiceError(
      payload?.message ||
        `Internal request to ${serviceName} (${normalizedPath}) failed with ${response.status}`,
      response.status || 502,
    );
  }

  return payload.data as T;
}
