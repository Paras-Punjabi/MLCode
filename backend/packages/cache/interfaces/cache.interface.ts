export interface LFUCache {
  push(key: string, value: unknown): Promise<void>;
  pop(): Promise<void>;
  get(key: string): Promise<unknown>;
  remove(key: string): Promise<void>;
}

export interface Cache {
  get(key: string): Promise<string | null>;
  set(key: string, ttl: number, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}
