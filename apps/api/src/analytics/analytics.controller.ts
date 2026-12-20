import { BadRequestException,Body,CanActivate,Controller,ExecutionContext,ForbiddenException,Get,Header,HttpException,HttpCode,Injectable,Post,Query,Req,ServiceUnavailableException,UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { AdminAuthGuard,type AdminRequest } from '../modules/auth/admin-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { audit,boundedTransaction,type AuditAction } from '../observability/database';
import { LogReadLimiter } from '../observability/application-logs.controller';
import { analyticsConfig } from './config';
import { AnalyticsDatabase } from './database';
import { capturePage,pageEvent } from './capture';
import { analyticsRange,featureMetrics,guestDeliveryMetrics,userMetrics,visitorMetrics } from './queries';
@Injectable()
export class AnalyticsReadGuard implements CanActivate {
 private limiter=new LogReadLimiter();
 canActivate(context:ExecutionContext){
  const actor=context.switchToHttp().getRequest<AdminRequest>().adminUser;
  if(!analyticsConfig.admin || !actor || !analyticsConfig.readers.has(actor.id.toLowerCase()))throw new ForbiddenException('Analytics access denied');
  if(!this.limiter.allow(actor.id))throw new HttpException('Analytics read limit exceeded',429);
  return true;
 }
}
@Controller('admin/analytics') @UseGuards(AdminAuthGuard,AnalyticsReadGuard)
export class AnalyticsController {
 constructor(private prisma:PrismaService,private database:AnalyticsDatabase){}
 private async read(kind:'users'|'features'|'visitors',raw:Record<string,unknown>){
  if(!analyticsConfig[kind])throw new ServiceUnavailableException('This analytics capture is disabled');
  const range=analyticsRange(raw);
  try{return await boundedTransaction(this.prisma,async tx=>{
   const data=kind==='users'?await userMetrics(tx,range):kind==='visitors'?await visitorMetrics(tx,range):{
    operations:await featureMetrics(tx,range),
    guestDelivery:await guestDeliveryMetrics(tx,range)
   };
   await audit(tx,('analytics.'+kind) as AuditAction,undefined,undefined,undefined,range);
   return{kind,...range,zone:'Europe/Podgorica',data,capture:{...this.database.queue.status(),retentionFailed:this.database.retentionFailed}};
  })}catch{throw new ServiceUnavailableException('Analytics unavailable; verify migration, permissions and database')}
 }
 @Get('users') @Header('Cache-Control','private, no-store') users(@Query()q:Record<string,unknown>){return this.read('users',q)}
 @Get('features') @Header('Cache-Control','private, no-store') features(@Query()q:Record<string,unknown>){return this.read('features',q)}
 @Get('visitors') @Header('Cache-Control','private, no-store') visitors(@Query()q:Record<string,unknown>){return this.read('visitors',q)}
}
@Controller('internal/analytics')
export class AnalyticsIngestController {
 private until=0;private count=0;
 @Post('page') @HttpCode(202) @Header('Cache-Control','private, no-store')
 page(@Req()request:Request,@Body()body:unknown){
  const provided=request.get('x-artboard-analytics') || '',expected=analyticsConfig.secret;
  if(!analyticsConfig.visitors || !expected || Buffer.byteLength(provided)!==Buffer.byteLength(expected) || !timingSafeEqual(Buffer.from(provided),Buffer.from(expected)))throw new ForbiddenException('Analytics ingest denied');
  const now=Date.now();if(now>=this.until){this.until=now+60000;this.count=0}if(++this.count>600)throw new HttpException('Analytics ingest limited',429);
  const row=pageEvent(body);if(!row)throw new BadRequestException('Invalid analytics event');
  capturePage(row);return{accepted:true}; // accepted into lossy queue, not durable acknowledgement
 }
}
