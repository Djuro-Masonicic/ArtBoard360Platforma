import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
export function analyticsRange(raw:Record<string,unknown>,now=new Date()){
 if(Object.keys(raw).some(key=>!['from','to'].includes(key)))throw new BadRequestException('Unknown analytics filter');
 const parse=(value:unknown,fallback:Date)=>{if(value===undefined)return fallback;if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString()!==value)throw new BadRequestException('Exact UTC timestamp required');return new Date(value)};
 const to=parse(raw.to,now),from=parse(raw.from,new Date(+to-7*86400000));
 if(+from>=+to || +to-+from>31*86400000 || +from<+now-89*86400000 || +to<+now-59*86400000 || +to>+now+60000)throw new BadRequestException('Select up to 31 retained days, ending within the last 59 days');
 return{from,to};
}
export async function userMetrics(tx:Prisma.TransactionClient,range:{from:Date;to:Date}){
 const{from,to}=range;
 // DISTINCT actor IDs across each entire window, never sums of daily uniques.
 const summary=await tx.$queryRaw`WITH ending AS (SELECT ((${to}::timestamptz-interval '1 microsecond') AT TIME ZONE 'Europe/Podgorica')::date AS day), bounds AS (
 SELECT day::timestamp AT TIME ZONE 'Europe/Podgorica' AS d,
 (day-6)::timestamp AT TIME ZONE 'Europe/Podgorica' AS w,
 (day-29)::timestamp AT TIME ZONE 'Europe/Podgorica' AS m FROM ending)
 SELECT count(DISTINCT "actorId") FILTER(WHERE "occurredAt">=b.d)::text AS dau,
 count(DISTINCT "actorId") FILTER(WHERE "occurredAt">=b.w)::text AS wau,
 count(DISTINCT "actorId")::text AS mau
 FROM "AnalyticsEvent",bounds b WHERE kind='activity' AND "occurredAt">=b.m AND "occurredAt"<${to}`;
 const period=await tx.$queryRaw`SELECT count(DISTINCT a."actorId")::text AS active,
 count(DISTINCT a."actorId") FILTER(WHERE EXISTS(SELECT 1 FROM "AnalyticsEvent" previous WHERE previous.kind='activity' AND previous."actorId"=a."actorId" AND previous."occurredAt">=${to}::timestamptz-interval '90 days' AND previous."occurredAt"<${from}))::text AS returning
 FROM "AnalyticsEvent" a WHERE a.kind='activity' AND a."occurredAt">=${from} AND a."occurredAt"<${to}`;
 // Legacy Prisma timestamps are UTC without a timezone. Convert the bound,
 // preserving the indexed column and avoiding dependence on session timezone.
 const registrations=await tx.$queryRaw`SELECT count(*)::text AS total FROM "ArtistAccount" WHERE "createdAt">=(${from}::timestamptz AT TIME ZONE 'UTC') AND "createdAt"<(${to}::timestamptz AT TIME ZONE 'UTC')`;
 const daily=await tx.$queryRaw`SELECT ("occurredAt" AT TIME ZONE 'Europe/Podgorica')::date::text AS day,count(DISTINCT "actorId")::text AS total
 FROM "AnalyticsEvent" WHERE kind='activity' AND "occurredAt">=${from} AND "occurredAt"<${to} GROUP BY 1 ORDER BY 1 LIMIT 32`;
 return{summary,period,registrations,daily};
}
export async function visitorMetrics(tx:Prisma.TransactionClient,{from,to}:{from:Date;to:Date}){
 const summary=await tx.$queryRaw`SELECT count(*)::text AS views,count(DISTINCT "visitorId")::text AS visitors,count(DISTINCT "sessionId")::text AS sessions
 FROM "AnalyticsEvent" WHERE kind='page' AND "occurredAt">=${from} AND "occurredAt"<${to}`;
 const daily=await tx.$queryRaw`SELECT ("occurredAt" AT TIME ZONE 'Europe/Podgorica')::date::text AS day,count(*)::text AS total FROM "AnalyticsEvent"
 WHERE kind='page' AND "occurredAt">=${from} AND "occurredAt"<${to} GROUP BY 1 ORDER BY 1 LIMIT 32`;
 const pages=await tx.$queryRaw`SELECT page,count(*)::text AS total FROM "AnalyticsEvent" WHERE kind='page' AND "occurredAt">=${from} AND "occurredAt"<${to} GROUP BY page ORDER BY count(*) DESC LIMIT 12`;
 return{summary,daily,pages};
}
export async function featureMetrics(tx:Prisma.TransactionClient,{from,to}:{from:Date;to:Date}){
 // Business rows are authoritative; no log-derived successes and no retry writes.
 // Cohort is accepted/created operations in the range, with their current state.
 return tx.$queryRaw`SELECT 'generator' AS feature,status,count(*)::text AS total FROM "PromotionGeneration" WHERE "createdAt">=${from} AND "createdAt"<${to} GROUP BY status
 UNION ALL SELECT 'qr',status,count(*)::text FROM "QrCardExport" WHERE "createdAt">=${from} AND "createdAt"<${to} GROUP BY status
 UNION ALL SELECT 'portfolio',status,count(*)::text FROM "PortfolioExportUsage" WHERE "createdAt">=${from} AND "createdAt"<${to} GROUP BY status
 UNION ALL SELECT 'submission',status::text,count(*)::text FROM "ArtistSubmission" WHERE "createdAt">=(${from}::timestamptz AT TIME ZONE 'UTC') AND "createdAt"<(${to}::timestamptz AT TIME ZONE 'UTC') GROUP BY status
 ORDER BY feature,status LIMIT 40`;
}
export async function guestDeliveryMetrics(tx:Prisma.TransactionClient,{from,to}:{from:Date;to:Date}){
 return tx.$queryRaw`SELECT e.outcome,count(*)::text AS total FROM "AnalyticsEvent" e JOIN "PortfolioPurchase" p ON p.id=e."operationId"
 WHERE e.kind='guest' AND p."artistAccountId" IS NULL AND e."occurredAt">=${from} AND e."occurredAt"<${to} GROUP BY e.outcome LIMIT 4`;
}
