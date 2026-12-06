import db from '../../database/connector';
import { usersTable } from '../../database/schema';
import { eq, count } from 'drizzle-orm';
import clerkClient from '../../configs/clerk.config';
import config from '../../configs/dotenv.config';
import { getClerkUserRole } from '../utils/clerk.utils';
import { RedisCache } from '../../problem-service/services/redis.service';
import { createLogger, serializeError } from '../../configs/logger.config';

const logger = createLogger('user-service');

export type InsertedUserType = typeof usersTable.$inferInsert;
export type SelectedUserType = typeof usersTable.$inferSelect;

export interface AdminClerkUserDetails {
  userId: string;
  username: string | null;
  name: string | null;
  email: string | null;
  imageUrl: string | null;
  role: string | null;
  isMLCodeUser: boolean;
  createdAt: number | null;
  lastSignInAt: number | null;
}

class UserService {
  private redisCache: RedisCache;

  constructor() {
    this.redisCache = new RedisCache();
  }
  async findAll() {
    return await db.select().from(usersTable);
  }

  async findById(userId: string) {
    const [row] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.userId, userId))
      .limit(1);
    return row ?? null;
  }

  async getDetailedUsersByIds(
    userIds: string[],
  ): Promise<Record<string, AdminClerkUserDetails>> {
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return {};
    }

    const detailsMap: Record<string, AdminClerkUserDetails> = {};
    const chunkSize = 100;

    for (let i = 0; i < uniqueIds.length; i += chunkSize) {
      const batch = uniqueIds.slice(i, i + chunkSize);
      try {
        const [response, orgMemberships] = await Promise.all([
          clerkClient.users.getUserList({
            userId: batch,
            limit: chunkSize,
          }),
          clerkClient.organizations
            .getOrganizationMembershipList({
              organizationId: config.CLERK_ORGANIZATION_ID,
              userId: batch,
              limit: chunkSize,
            })
            .catch((err) => {
              logger.warn('Failed to fetch org memberships for batch', {
                error: serializeError(err),
              });
              return { data: [] };
            }),
        ]);

        const orgRoleMap = new Map<string, string>();
        for (const membership of orgMemberships.data) {
          const uid = membership.publicUserData?.userId;
          if (uid && membership.role) {
            orgRoleMap.set(uid, membership.role);
          }
        }

        response.data.forEach((item) => {
          const fullName = [item.firstName, item.lastName]
            .filter(Boolean)
            .join(' ')
            .trim();
          const metadataRole =
            typeof item.publicMetadata?.role === 'string'
              ? item.publicMetadata.role
              : null;
          const role = orgRoleMap.get(item.id) ?? metadataRole;
          const isMLCodeUser = Boolean(item.publicMetadata?.isMLCodeUser);

          detailsMap[item.id] = {
            userId: item.id,
            username: item.username ?? null,
            name: fullName || item.username || null,
            email: item.primaryEmailAddress?.emailAddress ?? null,
            imageUrl: item.imageUrl ?? null,
            role,
            isMLCodeUser,
            createdAt: item.createdAt ?? null,
            lastSignInAt: item.lastSignInAt ?? null,
          };
        });
      } catch (err) {
        logger.warn('Failed to fetch batch user details from Clerk', {
          batchSize: batch.length,
          error: serializeError(err),
        });
      }
    }

    return detailsMap;
  }

  async getDetailedUserById(
    userId: string,
  ): Promise<AdminClerkUserDetails | null> {
    try {
      const [item, orgRole] = await Promise.all([
        clerkClient.users.getUser(userId),
        getClerkUserRole(userId),
      ]);
      const fullName = [item.firstName, item.lastName]
        .filter(Boolean)
        .join(' ')
        .trim();
      const metadataRole =
        typeof item.publicMetadata?.role === 'string'
          ? item.publicMetadata.role
          : null;
      return {
        userId: item.id,
        username: item.username ?? null,
        name: fullName || item.username || null,
        email: item.primaryEmailAddress?.emailAddress ?? null,
        imageUrl: item.imageUrl ?? null,
        role: orgRole ?? metadataRole,
        isMLCodeUser: Boolean(item.publicMetadata?.isMLCodeUser),
        createdAt: item.createdAt ?? null,
        lastSignInAt: item.lastSignInAt ?? null,
      };
    } catch (err) {
      logger.warn('Failed to fetch single user details from Clerk', {
        userId,
        error: serializeError(err),
      });
      return null;
    }
  }

  async getUsersById(userIds: string[]) {
    const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return {};
    }

    let usersDetails: {
      [key: string]: {
        username: string | null;
        email: string | undefined;
        name: string | null;
      };
    } = {};

    try {
      const data = await clerkClient.users.getUserList({
        userId: uniqueIds,
        limit: Math.min(Math.max(uniqueIds.length, 10), 100),
      });

      data.data.forEach((item) => {
        const fullName = [item.firstName, item.lastName]
          .filter(Boolean)
          .join(' ')
          .trim();
        usersDetails[item.id] = {
          username: item.username,
          email: item.primaryEmailAddress?.emailAddress,
          name: fullName || item.username || null,
        };
      });
    } catch (err) {
      logger.warn('Failed to fetch users summary from Clerk', {
        error: serializeError(err),
      });
      return {};
    }
    return usersDetails;
  }

  async upsert(user: InsertedUserType) {
    const [result] = await db
      .insert(usersTable)
      .values(user)
      .onConflictDoUpdate({ target: usersTable.userId, set: user })
      .returning();
    return result;
  }

  async delete(userId: string) {
    const [deleted] = await db
      .delete(usersTable)
      .where(eq(usersTable.userId, userId))
      .returning();

    return deleted ?? null;
  }

  async getUserDetailsFromClerk(username: string) {
    let data = await clerkClient.users.getUserList({
      username: [username],
    });
    if (!data.totalCount) return null;
    const userDetails = data['data'][0];
    const orgRole = await getClerkUserRole(userDetails.id);
    const metadataRole =
      typeof userDetails.publicMetadata?.role === 'string'
        ? userDetails.publicMetadata.role
        : null;
    return {
      id: userDetails.id,
      imageUrl: userDetails.imageUrl,
      hasImage: userDetails.hasImage,
      username: userDetails.username,
      firstName: userDetails.firstName,
      lastName: userDetails.lastName,
      role: orgRole ?? metadataRole,
      createdAt: userDetails.createdAt,
    };
  }

  async getTotalUsers() {
    try {
      const cacheData = await this.redisCache.get('total_users');
      if (cacheData) return parseInt(cacheData, 10);
    } catch (err) {
      logger.warn('Redis get failed for total_users, falling back to DB', {
        error: serializeError(err),
      });
    }

    const data = await db.select({ count: count() }).from(usersTable);
    if (data.length > 0) {
      try {
        await this.redisCache.set('total_users', 300, data[0].count.toString());
      } catch (err) {
        logger.warn('Redis set failed for total_users', {
          error: serializeError(err),
        });
      }
      return data[0].count;
    }
    return 0;
  }
}

export default UserService;
