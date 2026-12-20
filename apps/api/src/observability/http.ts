import { randomUUID } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { requestContext } from './request-context';
import { emit, routeTemplate } from './telemetry';
import { activity,guestDownload } from '../analytics/capture';
import { requestContext as actorContext } from './request-context';

export function observeHttp(request: Request, response: Response, next: NextFunction) {
  const context = { requestId: randomUUID(), errorReported: false };
  response.setHeader('X-Request-ID', context.requestId);
  requestContext.run(context, () => {
    const started = performance.now(); let recorded = false;
    const finish = (aborted: boolean) => requestContext.run(context, () => {
      if (recorded) return; recorded = true;
      const routeId = routeTemplate(request.route?.path);
      const actor=actorContext.getStore();
      if(routeId==='/portfolio-commerce/purchases/:id/pdf' && actor?.actorType!=='ADMIN') guestDownload(request.params?.id,response.statusCode,aborted);
      if(actor?.actorType==='ARTIST' && !/bot|crawler|spider|headless/i.test(request.get?.('user-agent') || '') && !request.get?.('purpose') && !request.get?.('next-router-prefetch')) activity(actor.actorId,request.method,routeId,response.statusCode,aborted);
      if (routeId === '/health' || routeId.startsWith('/health/')) return;
      const event = aborted ? 'http.aborted' : response.statusCode >= 500 && !context.errorReported ? 'http.failed' : 'http.completed';
      emit(event, { routeId, method: request.method, statusCode: response.statusCode, durationMs: performance.now() - started });
    });
    response.once('finish', () => finish(false));
    response.once('close', () => finish(!response.writableFinished));
    next();
  });
}
