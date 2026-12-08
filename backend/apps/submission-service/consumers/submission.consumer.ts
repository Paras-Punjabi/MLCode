import { EachMessagePayload } from 'kafkajs';
import { KafkaConsumer } from '../../../packages/kafka';
import { config } from '../../../packages/config';
import { createLogger, serializeError } from '../../../packages/logger';
import VerifySubmissionPipeline from '../utils/verify-submission.utils';

const logger = createLogger('submission-kafka-consumer');

export class SubmissionConsumer {
  private consumer!: KafkaConsumer;

  private async commitOffset(payload: EachMessagePayload) {
    await this.consumer.commit({
      partition: payload.partition,
      topic: payload.topic,
      offset: (Number(payload.message.offset) + 1).toString(),
    });
  }

  async consumeMessageCallback(payload: EachMessagePayload) {
    const startTime = process.hrtime.bigint();
    const rawValue = payload.message.value?.toString() ?? '';

    let payloadData: unknown;
    try {
      payloadData = JSON.parse(rawValue);
    } catch (err) {
      logger.error('Skipping malformed JSON submission message', {
        topic: payload.topic,
        partition: payload.partition,
        offset: payload.message.offset,
        error: serializeError(err),
      });
      await this.commitOffset(payload);
      return;
    }

    const record =
      payloadData && typeof payloadData === 'object'
        ? (payloadData as Record<string, unknown>)
        : {};
    const userId = record.userId;
    const problemSlug = record.problemSlug;

    if (
      typeof userId !== 'string' ||
      !userId.trim() ||
      typeof problemSlug !== 'string' ||
      !problemSlug.trim()
    ) {
      logger.error('Skipping invalid submission message payload', {
        topic: payload.topic,
        partition: payload.partition,
        offset: payload.message.offset,
        payloadData,
      });
      await this.commitOffset(payload);
      return;
    }

    try {
      logger.info('Processing submission message', {
        topic: payload.topic,
        partition: payload.partition,
        offset: payload.message.offset,
        userId,
        problemSlug,
      });

      const pipeline = new VerifySubmissionPipeline(userId, problemSlug);
      const result = await pipeline.runPipeline();

      await this.commitOffset(payload);

      const durationMs =
        Math.round(
          (Number(process.hrtime.bigint() - startTime) / 1_000_000) * 100,
        ) / 100;

      logger.info('Submission message processed and committed', {
        topic: payload.topic,
        partition: payload.partition,
        offset: payload.message.offset,
        userId,
        problemSlug,
        success: result?.success,
        durationMs,
      });
    } catch (err) {
      logger.error('Failed to process submission message', {
        topic: payload.topic,
        partition: payload.partition,
        offset: payload.message.offset,
        userId,
        problemSlug,
        error: serializeError(err),
      });
    }
  }

  async listen() {
    this.consumer = new KafkaConsumer(
      {
        groupId: 'mlcode-worker',
        allowAutoTopicCreation: true,
        retry: {
          initialRetryTime: 100,
          retries: 8,
        },
      },
      [config.KAFKA_TOPIC],
    );
    logger.info('Kafka Consumer Started', {
      groupId: 'mlcode-worker',
      topic: config.KAFKA_TOPIC,
    });
    await this.consumer.listen(this.consumeMessageCallback.bind(this));
  }
}

export default SubmissionConsumer;

if (require.main === module) {
  new SubmissionConsumer().listen().catch((err) => {
    logger.error('Failed to start submission consumer', {
      error: serializeError(err),
    });
    process.exit(1);
  });
}
