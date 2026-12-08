import { LFURedisCache, RedisCache } from '../../../packages/cache';
import { count, eq, max } from 'drizzle-orm';
import { db, problemsTable } from '../../../packages/database';

type InsertedProblemType = typeof problemsTable.$inferSelect;
type ProblemLevelType = NonNullable<InsertedProblemType['problemLevel']>;

/**
 * Internal problem catalog write and analytics operations used by gateway and admin callers.
 */
export default class InternalProblemService {
  private lfuRedis: LFURedisCache;
  private redisCache: RedisCache;

  constructor() {
    this.lfuRedis = new LFURedisCache();
    this.redisCache = new RedisCache();
  }

  async getProblemsCountByLevel(): Promise<
    { count: number; problemLevel: string }[]
  > {
    const totalProblemsCache = await this.redisCache.get(
      'total_problems_by_level',
    );
    if (totalProblemsCache !== null) {
      try {
        const parsed = JSON.parse(totalProblemsCache);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      } catch {
        // Ignore malformed legacy cache entry and recompute from DB
      }
    }

    const data = await db
      .select({ count: count(), problemLevel: problemsTable.problemLevel })
      .from(problemsTable)
      .groupBy(problemsTable.problemLevel);

    await this.redisCache.set(
      'total_problems_by_level',
      300,
      JSON.stringify(data),
    );

    return data;
  }

  async insertProblem(
    problemSlug: string,
    problemName: string,
    problemDesc: string,
    problemTags: string,
    problemLevel: ProblemLevelType,
  ) {
    const problemNumberData = await db
      .select({ maxProblemNumber: max(problemsTable.problemNumber) })
      .from(problemsTable);
    const problemNumber =
      problemNumberData.length > 0 && problemNumberData[0].maxProblemNumber
        ? problemNumberData[0].maxProblemNumber + 1
        : 1;

    const data = await db
      .insert(problemsTable)
      .values({
        problemNumber,
        problemSlug,
        problemDesc,
        problemLevel,
        problemName,
        problemTags,
      })
      .returning();
    await Promise.all([
      this.redisCache.remove('total_problems_by_level'),
      this.redisCache.remove('total_problems'),
    ]);
    return data;
  }

  async updateProblem(
    problemSlug: string,
    problemName: string,
    problemDesc: string,
    problemTags: string,
    problemLevel: ProblemLevelType,
  ) {
    const data = await db
      .update(problemsTable)
      .set({
        problemDesc,
        problemLevel,
        problemName,
        problemTags,
      })
      .where(eq(problemsTable.problemSlug, problemSlug))
      .returning();
    await Promise.all([
      this.lfuRedis.remove(problemSlug),
      this.redisCache.remove('total_problems_by_level'),
    ]);
    return data;
  }
}
