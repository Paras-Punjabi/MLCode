import http from 'http';
import clerkClient from '../../configs/clerk.config';
import config from '../../configs/dotenv.config';
import { createLogger, serializeError } from '../../configs/logger.config';

const logger = createLogger('clerk-utils');

function incomingMessagetoWebRequest(req: http.IncomingMessage): Request {
  const proto = (req.headers['x-forwarded-proto'] as string) || 'http';
  const host = req.headers.host || 'localhost';

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') {
      headers.set(key, value);
    } else if (Array.isArray(value)) {
      for (const item of value) {
        headers.append(key, item);
      }
    }
  }

  const url = `${proto}://${host}${req.url}`;
  return new Request(url, {
    method: req.method,
    headers,
  });
}

export async function verifySession(req: http.IncomingMessage) {
  try {
    const request = incomingMessagetoWebRequest(req);
    const session = await clerkClient.authenticateRequest(request);
    const auth = session.toAuth();
    const userId =
      auth && 'userId' in auth && typeof auth.userId === 'string'
        ? auth.userId
        : null;

    if (!session.isAuthenticated || !userId) {
      return {
        success: false,
        session: null,
        userId: null,
        statusCode: 401,
        message: 'Session is not active or valid',
      };
    }
    return {
      success: true,
      session,
      userId,
      statusCode: 200,
      message: 'Session is active and valid',
    };
  } catch (err) {
    logger.warn('Failed to verify Clerk session', {
      error: serializeError(err),
    });
    return {
      success: false,
      statusCode: 401,
      session: null,
      userId: null,
      error: err,
      message: 'Invalid Session',
    };
  }
}

export async function getClerkUserRole(userId: string): Promise<string | null> {
  try {
    const orgResponse = (
      await clerkClient.organizations.getOrganizationMembershipList({
        organizationId: config.CLERK_ORGANIZATION_ID,
        userId: [userId],
      })
    ).data;

    if (orgResponse.length > 0 && orgResponse[0].role) {
      return orgResponse[0].role;
    }

    const user = await clerkClient.users.getUser(userId);
    if (typeof user.publicMetadata?.role === 'string') {
      return user.publicMetadata.role;
    }
    return null;
  } catch (err) {
    logger.error('Failed to resolve Clerk user role', {
      userId,
      error: serializeError(err),
    });
    return null;
  }
}

export async function isClerkUserAdmin(userId: string): Promise<boolean> {
  const role = await getClerkUserRole(userId);
  return role === config.CLERK_ADMIN_ROLE;
}
