import { Partitioners } from 'kafkajs';
import { KafkaProducer } from '../../../packages/kafka';
import { config } from '../../../packages/config';
import type { SubmissionMessageType } from '../services/submission.service';

const producer = new KafkaProducer<SubmissionMessageType>(
  {
    allowAutoTopicCreation: true,
    createPartitioner: Partitioners.LegacyPartitioner,
  },
  config.KAFKA_TOPIC,
);

(async () => {
  const userId = process.argv[2];
  const problemSlug = process.argv[3];

  if (!userId || !problemSlug) {
    console.error(
      'Usage: tsx apps/submission-service/scripts/enqueue-submission.ts <userId> <problemSlug>',
    );
    process.exit(1);
  }

  try {
    await producer.push({ userId, problemSlug });
  } finally {
    await producer.disconnect();
  }
})();
