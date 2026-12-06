import { LFURedisCache, RedisCache } from '../services/redis.service';
import { eq, count, max } from 'drizzle-orm';
import db from '../../database/connector';
import { problemsTable } from '../../database/schema';

type InsertedProblemType = typeof problemsTable.$inferSelect;
type ProblemLevelType = NonNullable<InsertedProblemType['problemLevel']>;

export default class ProblemService {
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
        problemNumber: problemNumber,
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
