import { randomUUID } from 'node:crypto';
import { isUuid } from '../observability/config';
import { analyticsConfig } from './config';
export type AnalyticsInput={id:string; occurredAt:string; kind:'activity'|'page'|'guest'; actorId:string|null; visitorId:string|null; sessionId:string|null; page:string|null; operationId?:string; outcome?:string};
let sink:((row:AnalyticsInput)=>void)|undefined;
export function attachAnalyticsSink(next:(row:AnalyticsInput)=>void){sink=next;return()=>{if(sink===next)sink=undefined}}
export const pages=['home','artists','artist','gallery','artwork','portfolio','generator','qr','pricing','contact','other-public'] as const;
export function activity(actorId:unknown,method:string,route:unknown,status:number,aborted=false){
  if(!analyticsConfig.users || aborted || status<200 || status>=300 || !isUuid(actorId) || !['POST','PUT','PATCH','DELETE'].includes(method))return;
  // Explicit meaningful editor/profile writes; no polling, auth refresh, preview,
  // checkout/billing or arbitrary GET requests become active-user events.
  if(typeof route!=='string' || !/^\/(?:artist\/(?:promotions\/draft|promotions\/generations|qr-cards\/draft|qr-cards\/exports|dashboard\/profile)|portfolio-projects\/(?:from-profile|me\/:id|public\/:id|public\/:id\/generate-pdf|me\/:id\/collections\/commands)|artworks(?:\/:id)?)$/.test(route))return;
  try{sink?.({id:randomUUID(),occurredAt:new Date().toISOString(),kind:'activity',actorId:actorId.toLowerCase(),visitorId:null,sessionId:null,page:null})}catch{/* best effort, no business effect */}
}
export function pageEvent(body:unknown):AnalyticsInput|null{
  if(!body || typeof body!=='object' || Array.isArray(body))return null;
  const b=body as Record<string,unknown>;
  if(Object.keys(b).some(key=>!['id','visitorId','sessionId','page'].includes(key)) || !isUuid(b.id)||!isUuid(b.visitorId)||!isUuid(b.sessionId)||!pages.includes(b.page as typeof pages[number]))return null;
  return{id:b.id.toLowerCase(),occurredAt:new Date().toISOString(),kind:'page',actorId:null,visitorId:b.visitorId.toLowerCase(),sessionId:b.sessionId.toLowerCase(),page:b.page as string};
}
export function capturePage(row:AnalyticsInput){if(analyticsConfig.visitors){try{sink?.(row)}catch{/* no recursive logging */}}}
export function guestDownload(operationId:unknown,status:number,aborted:boolean){
 if(!analyticsConfig.features || !isUuid(operationId))return;
 // Observed delivery requests, not proof of a new render or saved file. Invalid
 // delivery credentials (4xx) do not create analytics operations.
 if(status>=400 && status<500 && !aborted)return;
 for(const outcome of ['attempted',aborted?'cancelled':status>=500?'failed':'completed']){
  try{sink?.({id:randomUUID(),occurredAt:new Date().toISOString(),kind:'guest',actorId:null,visitorId:null,sessionId:null,page:null,operationId:operationId.toLowerCase(),outcome})}catch{/* best effort */}
 }
}
