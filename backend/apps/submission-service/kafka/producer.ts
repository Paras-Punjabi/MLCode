import { KafkaProducer } from '../../../packages/kafka';
import { config } from '../../../packages/config';
import { Partitioners } from 'kafkajs';
import type { SubmissionMessageType } from '../services/submission.service';

const producer = new KafkaProducer<SubmissionMessageType>(
  {
    allowAutoTopicCreation: true,
    createPartitioner: Partitioners.LegacyPartitioner,
  },
  config.KAFKA_TOPIC
);

(async () => {
  const userId = process.argv[2];
  const problemSlug = process.argv[3];
  const message: SubmissionMessageType = { userId, problemSlug };
  await producer.push(message);
})();
