import Stream from 'stream';
import type { ZodType } from 'zod';

export interface ObjectStore {
  objectExists(bucketName: string, path: string): Promise<boolean>;
  getParsedJSONObject(
    bucketName: string,
    path: string,
  ): Promise<{
    success: boolean;
    data: Record<string, string> | null;
    message: string | null;
  }>;

  getParsedCSVObject(
    bucketName: string,
    path: string,
    rowSchema?: ZodType<Record<string, unknown>>,
  ): Promise<{
    success: boolean;
    data: Record<string, unknown>[] | null;
    message: string | null;
  }>;

  insertObject(
    bucketName: string,
    path: string,
    stream: Stream.Readable | Buffer,
    size: number,
  ): Promise<void>;
}
