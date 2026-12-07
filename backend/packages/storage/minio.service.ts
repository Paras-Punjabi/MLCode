import Stream from 'stream';
import csv from 'csv-parser';
import type { ZodType } from 'zod';
import minioClient from './minio.client';
import { createLogger, serializeError } from '../logger';
import { ObjectStore } from './interfaces/object-store.interface';

const logger = createLogger('minio-service');

async function readStreamToString(stream: Stream.Readable): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

export default class MinioService implements ObjectStore {
  async objectExists(bucketName: string, path: string) {
    try {
      await minioClient.statObject(bucketName, path);
      return true;
    } catch {
      return false;
    }
  }

  async getParsedJSONObject(bucketName: string, path: string) {
    try {
      const stream = await minioClient.getObject(bucketName, path);
      const raw = await readStreamToString(stream);
      return {
        success: true,
        data: JSON.parse(raw),
        message: 'JSON Object Parsed Successfully',
      };
    } catch (err) {
      logger.warn('Failed to parse JSON object from MinIO', {
        bucketName,
        path,
        error: serializeError(err),
      });
      return { success: false, data: null, message: 'Failed to parse schema' };
    }
  }

  async getParsedCSVObject(
    bucketName: string,
    path: string,
    rowSchema?: ZodType<Record<string, unknown>>,
  ) {
    try {
      if (!(await this.objectExists(bucketName, path))) {
        return {
          success: false,
          data: null,
          message: `${path.split('/').slice(-1)} does not exists`,
        };
      }
      const stream = await minioClient.getObject(bucketName, path);
      const rows: Record<string, unknown>[] = [];
      for await (const chunk of stream.pipe(csv())) {
        if (rowSchema) {
          const parsedChunk = rowSchema.safeParse(chunk);
          if (!parsedChunk.success) {
            return {
              success: false,
              data: null,
              message: 'Failed to parse CSV object',
            };
          }
          rows.push(parsedChunk.data);
        } else {
          rows.push(chunk as Record<string, unknown>);
        }
      }
      return {
        success: true,
        data: rows,
        message: 'CSV Object Parsed Successfully',
      };
    } catch (err) {
      logger.warn('Failed to parse CSV object from MinIO', {
        bucketName,
        path,
        error: serializeError(err),
      });
      return {
        success: false,
        data: null,
        message: 'Failed to parse CSV object',
      };
    }
  }

  async insertObject(
    bucketName: string,
    path: string,
    stream: Stream.Readable | Buffer<ArrayBufferLike>,
    size: number,
  ) {
    await minioClient.putObject(bucketName, path, stream, size, {
      lastUpdated: new Date().toDateString(),
    });
  }
}
