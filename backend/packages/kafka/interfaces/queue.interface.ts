export interface QueueProducer<TMessage = Record<string, unknown>> {
  connect(): Promise<void>;
  push(message: TMessage): Promise<void>;
  disconnect(): Promise<void>;
}

export interface QueueConsumer<TPayload = unknown, TOffset = unknown> {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  listen(callback: (payload: TPayload) => Promise<void>): Promise<void>;
  commit(offset: TOffset): Promise<void>;
}
