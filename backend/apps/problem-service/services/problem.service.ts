import { LFURedisCache, RedisCache } from '../../../packages/cache';
import { count, eq } from 'drizzle-orm';
import { db, problemsTable } from '../../../packages/database';

type InsertedProblemType = typeof problemsTable.$inferSelect;

export default class ProblemService {
  private lfuRedis: LFURedisCache;
  private redisCache: RedisCache;

  constructor() {
    this.lfuRedis = new LFURedisCache();
    this.redisCache = new RedisCache();
  }

  async getProblemsCount(): Promise<number> {
    const totalProblemsCache = await this.redisCache.get('total_problems');
    if (totalProblemsCache !== null) {
      const parsed = Number.parseInt(totalProblemsCache, 10);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }

    const totalProblemsResult = await db
      .select({ count: count() })
      .from(problemsTable);

    const totalProblems =
      totalProblemsResult.length > 0 ? totalProblemsResult[0].count : 0;

    await this.redisCache.set(
      'total_problems',
      300,
      totalProblems.toString(),
    );

    return totalProblems;
  }

  async getProblems(page: number, limit: number) {
    const totalProblems = await this.getProblemsCount();
    const totalPages = Math.ceil(totalProblems / limit);

    const data = await db
      .select()
      .from(problemsTable)
      .offset((page - 1) * limit)
      .limit(limit)
      .orderBy(problemsTable.problemNumber);

    return { data, totalProblems, totalPages };
  }

  async getProblemBySlug(problemSlug: string): Promise<InsertedProblemType[]> {
    const cached = await this.lfuRedis.get<InsertedProblemType[]>(problemSlug);
    if (Array.isArray(cached) && cached.length > 0) {
      return cached;
    }

    const data = await db
      .select()
      .from(problemsTable)
      .where(eq(problemsTable.problemSlug, problemSlug));

    if (data.length > 0) {
      await this.lfuRedis.push(problemSlug, data);
    }

    return data;
  }
}
