import { db, submissionsTable } from '../../../packages/database';
import { eq } from 'drizzle-orm';
import { KafkaProducer } from '../../../packages/kafka';
import { config } from '../../../packages/config';
import { createLogger, serializeError } from '../../../packages/logger';
import { fetchUserSubmissions } from '../utils/submission-query.utils';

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
    return fetchUserSubmissions(userId, problemSlug);
  }

  async pushSubmissionToKafka(userId: string, problemSlug: string) {
    const message: SubmissionMessageType = { userId, problemSlug };
    await producer.push(message);
  }
}

export default SubmissionService;
