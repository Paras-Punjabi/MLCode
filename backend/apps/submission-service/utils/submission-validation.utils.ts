import { Request } from 'express';

const PROBLEM_SLUG_REGEX = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function isValidProblemSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.length <= 128 &&
    PROBLEM_SLUG_REGEX.test(value.trim())
  );
}

export function resolveSubmissionUserId(req: Request):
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
    return { ok: true, userId: authUserId };
  }

  if (!bodyUserId) {
    return { ok: false, statusCode: 400, message: 'userId is required' };
  }

  return { ok: true, userId: bodyUserId };
}
