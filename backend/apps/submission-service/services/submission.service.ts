import { db, problemsTable, submissionsTable } from '../../../packages/database';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { KafkaProducer } from '../../../packages/kafka';
import { config } from '../../../packages/config';
import { createLogger, serializeError } from '../../../packages/logger';

const logger = createLogger('submission-service');

export type SubmissionMessageType = {
  userId: string;
  problemSlug: string;
};

type InsertedSubmissionType = typeof submissionsTable.$inferInsert;

const producer = new KafkaProducer<SubmissionMessageType>(
  {
    allowAutoTopicCreation: true,
  },
  config.KAFKA_TOPIC,
);

producer.connect().catch((err) => {
  logger.warn('Initial Kafka producer connect deferred', {
    error: serializeError(err),
  });
});

class SubmissionService {
  async addPendingSubmission(userId: string, problemSlug: string) {
    let [data] = await db
      .insert(submissionsTable)
      .values({
        userId,
        problemSlug,
        status: 'PENDING',
        verdict: 'Submission Queued',
      })
      .returning();
    return data;
  }

  async updateSubmission(
    data: Omit<InsertedSubmissionType, 'userId' | 'problemSlug'>
  ) {
    await db
      .update(submissionsTable)
      .set(data)
      .where(eq(submissionsTable.submissionId, data.submissionId!));
  }

  async getSubmissions(userId: string, problemSlug: string | undefined) {
    let data = null;
    if (problemSlug) {
      data = await db
        .select()
        .from(submissionsTable)
        .where(
          and(
            eq(submissionsTable.userId, userId),
            eq(submissionsTable.problemSlug, problemSlug)
          )
        )
        .orderBy(desc(submissionsTable.createdAt));
    } else {
      data = await db
        .select()
        .from(submissionsTable)
        .where(eq(submissionsTable.userId, userId))
        .orderBy(desc(submissionsTable.createdAt));
    }
    return data;
  }

  async pushSubmissionToKafka(userId: string, problemSlug: string) {
    const message: SubmissionMessageType = { userId, problemSlug };
    await producer.push(message);
  }

  async getPublicProfileStats(userId: string) {
    const [problemCounts, userSubmissions] = await Promise.all([
      db
        .select({
          problemLevel: problemsTable.problemLevel,
          count: sql<number>`cast(count(*) as int)`,
        })
        .from(problemsTable)
        .groupBy(problemsTable.problemLevel),
      db
        .select({
          submissionId: submissionsTable.submissionId,
          problemSlug: submissionsTable.problemSlug,
          problemNumber: problemsTable.problemNumber,
          problemName: problemsTable.problemName,
          problemLevel: problemsTable.problemLevel,
          status: submissionsTable.status,
          createdAt: submissionsTable.createdAt,
        })
        .from(submissionsTable)
        .innerJoin(
          problemsTable,
          eq(submissionsTable.problemSlug, problemsTable.problemSlug),
        )
        .where(eq(submissionsTable.userId, userId))
        .orderBy(desc(submissionsTable.createdAt)),
    ]);

    const totalByLevel = {
      EASY: problemCounts.find((c) => c.problemLevel === 'EASY')?.count ?? 0,
      MEDIUM:
        problemCounts.find((c) => c.problemLevel === 'MEDIUM')?.count ?? 0,
      HARD: problemCounts.find((c) => c.problemLevel === 'HARD')?.count ?? 0,
    };

    const solvedMap = new Map<
      string,
      {
        problemSlug: string;
        problemNumber: number | null;
        problemName: string;
        problemLevel: 'EASY' | 'MEDIUM' | 'HARD';
        solvedAt: Date;
      }
    >();
    const attemptedSlugs = new Set<string>();
    let acceptedSubmissions = 0;

    for (const sub of userSubmissions) {
      attemptedSlugs.add(sub.problemSlug);
      if (sub.status === 'ACCEPTED') {
        acceptedSubmissions += 1;
        if (!solvedMap.has(sub.problemSlug)) {
          solvedMap.set(sub.problemSlug, {
            problemSlug: sub.problemSlug,
            problemNumber: sub.problemNumber,
            problemName: sub.problemName,
            problemLevel: sub.problemLevel,
            solvedAt: sub.createdAt,
          });
        }
      }
    }

    const solvedProblems = Array.from(solvedMap.values()).sort(
      (a, b) => (a.problemNumber ?? 0) - (b.problemNumber ?? 0),
    );

    const totalSubmissions = userSubmissions.length;
    const acceptanceRate =
      totalSubmissions > 0
        ? Math.round((acceptedSubmissions / totalSubmissions) * 1000) / 10
        : 0;

    return {
      stats: {
        solvedProblemsCount: solvedProblems.length,
        attemptedProblemsCount: attemptedSlugs.size,
        totalProblemsCount:
          totalByLevel.EASY + totalByLevel.MEDIUM + totalByLevel.HARD,
        totalSubmissions,
        acceptedSubmissions,
        acceptanceRate,
      },
      difficultyStats: {
        EASY: {
          solved: solvedProblems.filter((p) => p.problemLevel === 'EASY')
            .length,
          total: totalByLevel.EASY,
        },
        MEDIUM: {
          solved: solvedProblems.filter((p) => p.problemLevel === 'MEDIUM')
            .length,
          total: totalByLevel.MEDIUM,
        },
        HARD: {
          solved: solvedProblems.filter((p) => p.problemLevel === 'HARD')
            .length,
          total: totalByLevel.HARD,
        },
      },
      solvedProblems,
      recentSubmissions: userSubmissions.slice(0, 10).map((s) => ({
        submissionId: s.submissionId,
        problemSlug: s.problemSlug,
        problemNumber: s.problemNumber,
        problemName: s.problemName,
        problemLevel: s.problemLevel,
        status: s.status,
        createdAt: s.createdAt,
      })),
    };
  }

  async getAllUserSubmissionStats() {
    return await db
      .select({
        userId: submissionsTable.userId,
        totalSubmissions: sql<number>`cast(count(*) as int)`,
        acceptedSubmissions: sql<number>`cast(sum(case when ${submissionsTable.status} = 'ACCEPTED' then 1 else 0 end) as int)`,
        attemptedSubmissions: sql<number>`cast(sum(case when ${submissionsTable.status} = 'ATTEMPTED' then 1 else 0 end) as int)`,
        failedSubmissions: sql<number>`cast(sum(case when ${submissionsTable.status} = 'FAILED' then 1 else 0 end) as int)`,
        pendingSubmissions: sql<number>`cast(sum(case when ${submissionsTable.status} = 'PENDING' then 1 else 0 end) as int)`,
        attemptedProblems: sql<number>`cast(count(distinct ${submissionsTable.problemSlug}) as int)`,
        solvedProblems: sql<number>`cast(count(distinct case when ${submissionsTable.status} = 'ACCEPTED' then ${submissionsTable.problemSlug} end) as int)`,
        lastSubmissionAt: sql<string | null>`max(${submissionsTable.createdAt})`,
      })
      .from(submissionsTable)
      .groupBy(submissionsTable.userId);
  }

  async getSubmissionAnalytics() {
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
    fourteenDaysAgo.setHours(0, 0, 0, 0);

    const [statusCounts, dailyRows, topProblemRows, recentSubmissions] =
      await Promise.all([
        db
          .select({
            status: submissionsTable.status,
            count: sql<number>`cast(count(*) as int)`,
          })
          .from(submissionsTable)
          .groupBy(submissionsTable.status),
        db
          .select({
            date: sql<string>`to_char(date_trunc('day', ${submissionsTable.createdAt}), 'YYYY-MM-DD')`,
            status: submissionsTable.status,
            count: sql<number>`cast(count(*) as int)`,
          })
          .from(submissionsTable)
          .where(gte(submissionsTable.createdAt, fourteenDaysAgo))
          .groupBy(
            sql`date_trunc('day', ${submissionsTable.createdAt})`,
            submissionsTable.status,
          ),
        db
          .select({
            problemSlug: submissionsTable.problemSlug,
            total: sql<number>`cast(count(*) as int)`,
            accepted: sql<number>`cast(sum(case when ${submissionsTable.status} = 'ACCEPTED' then 1 else 0 end) as int)`,
          })
          .from(submissionsTable)
          .groupBy(submissionsTable.problemSlug)
          .orderBy(desc(sql`count(*)`))
          .limit(6),
        db
          .select({
            submissionId: submissionsTable.submissionId,
            userId: submissionsTable.userId,
            problemSlug: submissionsTable.problemSlug,
            status: submissionsTable.status,
            verdict: submissionsTable.verdict,
            createdAt: submissionsTable.createdAt,
          })
          .from(submissionsTable)
          .orderBy(desc(submissionsTable.createdAt))
          .limit(8),
      ]);

    const allStatuses = ['ACCEPTED', 'ATTEMPTED', 'PENDING', 'FAILED'] as const;
    const byStatus = allStatuses.map((status) => ({
      status,
      count: statusCounts.find((s) => s.status === status)?.count ?? 0,
    }));

    const totalSubmissions = byStatus.reduce((acc, s) => acc + s.count, 0);
    const acceptedCount =
      byStatus.find((s) => s.status === 'ACCEPTED')?.count ?? 0;
    const acceptanceRate =
      totalSubmissions > 0
        ? Math.round((acceptedCount / totalSubmissions) * 1000) / 10
        : 0;

    const dailyMap = new Map<
      string,
      { date: string; label: string; total: number; accepted: number; failed: number }
    >();
    for (let i = 0; i < 14; i++) {
      const d = new Date(fourteenDaysAgo);
      d.setDate(fourteenDaysAgo.getDate() + i);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      dailyMap.set(iso, { date: iso, label, total: 0, accepted: 0, failed: 0 });
    }

    for (const row of dailyRows) {
      const entry = dailyMap.get(row.date);
      if (!entry) continue;
      entry.total += row.count;
      if (row.status === 'ACCEPTED') entry.accepted += row.count;
      if (row.status === 'FAILED') entry.failed += row.count;
    }

    const topProblems = topProblemRows.map((row) => ({
      problemSlug: row.problemSlug,
      total: row.total,
      accepted: row.accepted,
      acceptanceRate:
        row.total > 0 ? Math.round((row.accepted / row.total) * 1000) / 10 : 0,
    }));

    return {
      totalSubmissions,
      acceptedCount,
      acceptanceRate,
      byStatus,
      dailyTrend: Array.from(dailyMap.values()),
      topProblems,
      recentSubmissions,
    };
  }
}

export default SubmissionService;
