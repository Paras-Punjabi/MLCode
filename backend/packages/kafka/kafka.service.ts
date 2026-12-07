import {
  Consumer,
  ConsumerConfig,
  EachMessageHandler,
  EachMessagePayload,
  Kafka,
  Partitioners,
  Producer,
  ProducerConfig,
  TopicPartitionOffsetAndMetadata,
  logLevel,
} from 'kafkajs';
import { config } from '../config';
import { createLogger, serializeError } from '../logger';
import type {
  QueueConsumer,
  QueueProducer,
} from './interfaces/queue.interface';

const logger = createLogger('kafka-service');

const toWinstonLevel = (level: logLevel): string => {
  switch (level) {
    case logLevel.ERROR:
    case logLevel.NOTHING:
      return 'error';
    case logLevel.WARN:
      return 'warn';
    case logLevel.INFO:
      return 'info';
    case logLevel.DEBUG:
    default:
      return 'debug';
  }
};

export class KafkaService {
  protected kafka: Kafka;
  constructor() {
    this.kafka = new Kafka({
      brokers: config.KAFKA_BROKERS.split(','),
      clientId: 'mlcode-kafka',
      logLevel: logLevel.WARN,
      logCreator:
        () =>
        ({ namespace, level, log }) => {
          const { message, ...extra } = log;
          const prefix = namespace ? `[kafkajs:${namespace}]` : '[kafkajs]';
          logger.log(toWinstonLevel(level), `${prefix} ${message}`, extra);
        },
    });
  }

  protected getKafkaProducer(producerConfig: ProducerConfig) {
    return this.kafka.producer({
      createPartitioner: Partitioners.LegacyPartitioner,
      ...producerConfig,
    });
  }

  protected getKafkaConsumer(consumerConfig: ConsumerConfig) {
    return this.kafka.consumer(consumerConfig);
  }
}

export class KafkaProducer<TMessage = Record<string, unknown>>
  extends KafkaService
  implements QueueProducer<TMessage>
{
  protected producer: Producer;
  protected kafkaTopic: string;
  protected isConnected: boolean;

  constructor(producerConfig: ProducerConfig, kafkaTopic: string) {
    super();
    this.producer = this.getKafkaProducer(producerConfig);
    this.kafkaTopic = kafkaTopic;
    this.isConnected = false;
  }

  async connect() {
    if (this.isConnected) return;
    await this.producer.connect();
    this.isConnected = true;
  }

  async push(message: TMessage) {
    await this.connect();
    const messageValue = JSON.stringify(message);
    try {
      await this.producer.send({
        topic: this.kafkaTopic,
        messages: [{ value: messageValue }],
      });
    } catch (err) {
      logger.error('Kafka producer failed to send message', {
        topic: this.kafkaTopic,
        error: serializeError(err),
      });
      throw err;
    }
  }

  async disconnect() {
    if (!this.isConnected) return;
    await this.producer.disconnect();
    this.isConnected = false;
  }
}

export class KafkaConsumer
  extends KafkaService
  implements QueueConsumer<EachMessagePayload, TopicPartitionOffsetAndMetadata>
{
  protected consumer: Consumer;
  protected isConnected: boolean;
  protected kafkaTopics: string[];

  constructor(consumerConfig: ConsumerConfig, kafkaTopics: string[]) {
    super();
    this.consumer = this.getKafkaConsumer(consumerConfig);
    this.isConnected = false;
    this.kafkaTopics = kafkaTopics;
  }

  async connect() {
    if (this.isConnected) return;
    await this.consumer.connect();
    await this.consumer.subscribe({ topics: this.kafkaTopics });
    this.isConnected = true;
  }

  async disconnect() {
    if (!this.isConnected) return;
    await this.consumer.disconnect();
    this.isConnected = false;
  }

  async listen(callback: EachMessageHandler) {
    await this.connect();
    await this.consumer.run({
      autoCommit: false,
      eachMessage: async (payload: EachMessagePayload) => {
        logger.debug('Kafka message received', {
          topic: payload.topic,
          partition: payload.partition,
          offset: payload.message.offset,
          value: payload.message.value?.toString(),
        });
        await callback(payload);
      },
    });
  }

  async commit(message: TopicPartitionOffsetAndMetadata) {
    await this.consumer.commitOffsets([message]);
  }
}
