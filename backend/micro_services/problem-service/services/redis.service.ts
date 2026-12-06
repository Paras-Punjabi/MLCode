import Redis from 'ioredis';
import config from '../../configs/dotenv.config';
import { createLogger, serializeError } from '../../configs/logger.config';
import { LFUCache, Cache } from '../core/cache.interface';

const logger = createLogger('redis-service');

let sharedRedisClient: Redis | null = null;

function getRedisClient(): Redis {
  if (!sharedRedisClient) {
    sharedRedisClient = new Redis(config.REDIS_URI, {
      maxRetriesPerRequest: 2,
      enableReadyCheck: true,
    });
    sharedRedisClient.on('error', (err) => {
      logger.warn('Redis connection error', { error: serializeError(err) });
    });
  }
  return sharedRedisClient;
}

export class RedisCache implements Cache {
  private client: Redis;

  constructor() {
    this.client = getRedisClient();
  }

  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (err) {
      logger.warn('RedisCache get failed', {
        key,
        error: serializeError(err),
      });
      return null;
    }
  }

  async set(key: string, ttl: number, value: string): Promise<void> {
    try {
      await this.client.setex(key, ttl, value);
    } catch (err) {
      logger.warn('RedisCache set failed', {
        key,
        error: serializeError(err),
      });
    }
  }

  async remove(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch (err) {
      logger.warn('RedisCache remove failed', {
        key,
        error: serializeError(err),
      });
    }
  }
}

export class LFURedisCache implements LFUCache {
  private client: Redis;
  private sortedSetName: string;
  private hashSetName: string;
  private initalFrequency: number;
  private maxLength: number;

  constructor() {
    this.client = getRedisClient();
    this.sortedSetName = config.REDIS_SORTED_SET_NAME;
    this.hashSetName = config.REDIS_HASHSET_NAME;
    this.initalFrequency = 1;
    this.maxLength = 3;
  }

  async getCurrentLength(): Promise<number> {
    return await this.client.zcard(this.sortedSetName);
  }

  async incrementFrequency(id: string): Promise<void> {
    await this.client.zincrby(this.sortedSetName, 1, id);
  }

  async push(id: string, value: unknown): Promise<void> {
    try {
      const value_string = JSON.stringify(value);
      const frequency_string = await this.client.zscore(this.sortedSetName, id);
      if (frequency_string != null) {
        await this.incrementFrequency(id);
      } else {
        const currentLength = await this.getCurrentLength();
        if (currentLength >= this.maxLength) {
          await this.pop();
        }
        await Promise.all([
          this.client.zadd(this.sortedSetName, this.initalFrequency, id),
          this.client.hset(this.hashSetName, id, value_string),
        ]);
      }
    } catch (err) {
      logger.warn('LFURedisCache push failed', {
        id,
        error: serializeError(err),
      });
    }
  }

  async get<T = unknown>(id: string): Promise<T | null> {
    try {
      const frequency = await this.client.zscore(this.sortedSetName, id);
      if (frequency == null) return null;

      const raw = await this.client.hget(this.hashSetName, id);
      if (!raw) {
        await this.client.zrem(this.sortedSetName, id);
        return null;
      }

      await this.incrementFrequency(id);
      return JSON.parse(raw) as T;
    } catch (err) {
      logger.warn('LFURedisCache get failed', {
        id,
        error: serializeError(err),
      });
      return null;
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await Promise.all([
        this.client.zrem(this.sortedSetName, id),
        this.client.hdel(this.hashSetName, id),
      ]);
    } catch (err) {
      logger.warn('LFURedisCache remove failed', {
        id,
        error: serializeError(err),
      });
    }
  }

  async pop(): Promise<void> {
    try {
      const leastFrequencyIds = await this.client.zrange(
        this.sortedSetName,
        0,
        0,
      );
      if (leastFrequencyIds.length > 0) {
        const leastFrequencyId = leastFrequencyIds[0];
        await Promise.all([
          this.client.zrem(this.sortedSetName, leastFrequencyId),
          this.client.hdel(this.hashSetName, leastFrequencyId),
        ]);
      }
    } catch (err) {
      logger.warn('LFURedisCache pop failed', { error: serializeError(err) });
    }
  }
}
