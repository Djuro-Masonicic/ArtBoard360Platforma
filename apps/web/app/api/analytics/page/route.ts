import { invalidRequestOrigin } from "@/lib/request-origin";
import {NextRequest} from 'next/server';
import {serverEnv} from '@/lib/env';
import {analyticsAllowed} from '@/lib/cookie-consent';
import {analyticsPages} from '@/lib/analytics';
export const dynamic='force-dynamic';
let until=0,count=0;
export async function POST(request:NextRequest){
 const reply=(status:number)=>new Response(null,{status,headers:{'Cache-Control':'private, no-store'}});
 const secret=process.env.ANALYTICS_INGEST_SECRET || '';
 if(process.env.ANALYTICS_VISITORS_ENABLED!=='true'||secret.length<32)return reply(204);
 if(invalidRequestOrigin(request, true) || request.headers.get('sec-fetch-site')!=='same-origin')return reply(403);
 if(request.cookies.has('artboard_admin_session') || !analyticsAllowed(request.headers.get('cookie')||'') || request.headers.has('purpose') || request.headers.has('next-router-prefetch') || /bot|crawler|spider|headless/i.test(request.headers.get('user-agent')||''))return reply(204);
 const now=Date.now();if(now>=until){until=now+60000;count=0}if(++count>600)return reply(429);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return reply(415);
 let body:Record<string,unknown>;
 try{
  // Bound the stream, including chunked requests without Content-Length.
  const reader=request.body?.getReader();if(!reader)return reply(400);let chunks:Uint8Array[]=[],bytes=0,expired=false;
  const deadline=setTimeout(()=>{expired=true;void reader.cancel().catch(()=>{})},1500);
  try{for(;;){const{done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>512){await reader.cancel();return reply(413)}chunks.push(value)}}finally{clearTimeout(deadline)}
  if(expired)return reply(408);
  body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==4||Object.keys(body).some(key=>!['id','visitorId','sessionId','page'].includes(key))||!['id','visitorId','sessionId'].every(key=>typeof body[key]==='string'&&uuid.test(body[key] as string))||!analyticsPages.includes(body.page as typeof analyticsPages[number]))return reply(400);
 }catch{return reply(400)}
 try{const response=await fetch(serverEnv.apiBaseUrl+'/internal/analytics/page',{method:'POST',headers:{'Content-Type':'application/json','X-Artboard-Analytics':secret},body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(1500)});return reply(response.ok?202:503)}catch{return reply(503)}
}
