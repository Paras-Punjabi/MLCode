import { Request } from 'express';
import { config } from '../../../packages/config';

const K8S_LABEL_VALUE_REGEX = /^[A-Za-z0-9]([-A-Za-z0-9_.]*[A-Za-z0-9])?$/;
const PROBLEM_SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isValidK8sLabelValue(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 63 &&
    K8S_LABEL_VALUE_REGEX.test(value)
  );
}

export function isValidProblemSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 63 &&
    PROBLEM_SLUG_REGEX.test(value)
  );
}

export function isValidSessionId(value: unknown): value is string {
  return isValidK8sLabelValue(value);
}

export function resolveRequestUserId(req: Request):
  | { ok: true; userId: string }
  | { ok: false; statusCode: number; message: string } {
  const headerUserId = req.headers['x-user-id'];
  const authUserId =
    typeof headerUserId === 'string' && headerUserId.trim().length > 0
      ? headerUserId.trim()
      : null;

  const bodyUserId =
    typeof req.body?.userId === 'string' && req.body.userId.trim().length > 0
      ? req.body.userId.trim()
      : null;

  if (authUserId) {
    if (bodyUserId && bodyUserId !== authUserId) {
      return {
        ok: false,
        statusCode: 403,
        message: 'Forbidden: userId mismatch',
      };
    }
    if (!isValidK8sLabelValue(authUserId)) {
      return { ok: false, statusCode: 400, message: 'Invalid userId format' };
    }
    return { ok: true, userId: authUserId };
  }

  if (!bodyUserId || !isValidK8sLabelValue(bodyUserId)) {
    return { ok: false, statusCode: 400, message: 'Valid userId is required' };
  }

  return { ok: true, userId: bodyUserId };
}

export function resolveRequestUserRole(req: Request): string | null {
  const headerRole = req.headers['x-user-role'];
  return typeof headerRole === 'string' && headerRole.trim().length > 0
    ? headerRole.trim()
    : null;
}

export function isProOrAdminRole(role: string | null): boolean {
  if (!role) return false;
  const normalized = role.toLowerCase();
  return (
    role === config.CLERK_PRO_MEMBER_ROLE ||
    role === config.CLERK_ADMIN_ROLE ||
    normalized === 'pro_member' ||
    normalized === 'admin'
  );
}

export function getMaxSessionsForRole(role: string | null): number {
  return isProOrAdminRole(role)
    ? config.PRO_MEMBER_MAX_NOTEBOOK_SESSIONS
    : config.MEMBER_MAX_NOTEBOOK_SESSIONS;
}
