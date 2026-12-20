import { AsyncLocalStorage } from 'node:async_hooks';
import { isUuid } from './config';

export type ObservationContext = {
  requestId?: string;
  correlationId?: string;
  actorType?: 'ADMIN' | 'ARTIST';
  actorId?: string;
  errorReported?: boolean;
  routeId?: string;
};
export const requestContext = new AsyncLocalStorage<ObservationContext>();
export function verifiedActor(actorType: 'ADMIN' | 'ARTIST', actorId: string) {
  const context = requestContext.getStore();
  if (context && isUuid(actorId)) Object.assign(context, { actorType, actorId });
}
