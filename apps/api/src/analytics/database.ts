import { Injectable,OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { boundedTransaction } from '../observability/database';
import { registerAnalyticsDrain } from './lifecycle';
import { analyticsConfig } from './config';
import { attachAnalyticsSink,type AnalyticsInput } from './capture';
import { AnalyticsQueue } from './queue';
@Injectable()
export class AnalyticsDatabase implements OnModuleInit {
  constructor(private readonly prisma:PrismaService){}
  readonly queue=new AnalyticsQueue(rows=>this.write(rows));
  private timer?:ReturnType<typeof setInterval>; private active?:Promise<void>;
  retentionFailed=false;
  onModuleInit(){
    if(!analyticsConfig.users && !analyticsConfig.visitors && !analyticsConfig.features)return;
    const detach=attachAnalyticsSink(row=>this.queue.add(row));let retainAt=Date.now()+3600000;
    this.timer=setInterval(()=>{if(this.active)return;this.active=this.queue.flush().then(async()=>{
      if(analyticsConfig.retention && Date.now()>=retainAt){retainAt=Date.now()+3600000;try{await this.retain();this.retentionFailed=false}catch{this.retentionFailed=true}}
    }).catch(()=>{/* queue counters expose failure; no infinite retry */}).finally(()=>{this.active=undefined})},1000);this.timer.unref();
    registerAnalyticsDrain(async()=>{clearInterval(this.timer);detach();await this.active;await this.queue.close()});
  }
  private async write(rows:AnalyticsInput[]){
    await boundedTransaction(this.prisma,async tx=>{
      await tx.$executeRaw`INSERT INTO "AnalyticsEvent" (id,"occurredAt",kind,"actorId","visitorId","sessionId",page,"operationId",outcome)
        SELECT x.id::uuid,x."occurredAt"::timestamptz,x.kind,x."actorId"::uuid,x."visitorId"::uuid,x."sessionId"::uuid,x.page,x."operationId"::uuid,x.outcome
        FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(id text,"occurredAt" text,kind text,"actorId" text,"visitorId" text,"sessionId" text,page text,"operationId" text,outcome text)
        ON CONFLICT DO NOTHING`;
    });
  }
  async retain(){return boundedTransaction(this.prisma,tx=>tx.$queryRaw`SELECT public.artboard_retain_analytics()`)}
}
