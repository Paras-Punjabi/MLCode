import { AsyncLocalStorage } from 'async_hooks';

export interface RequestContextStore {
  requestId: string;
  userId?: string;
  userRole?: string;
}

export const requestContext = new AsyncLocalStorage<RequestContextStore>();

export function getRequestContext(): RequestContextStore | undefined {
  return requestContext.getStore();
}

export function setRequestUser(userId: string, userRole?: string): void {
  const store = requestContext.getStore();
  if (store) {
    store.userId = userId;
    if (userRole) {
      store.userRole = userRole;
    }
  }
}
