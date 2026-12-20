import { requestOrigin } from "@/lib/request-origin";
import { NextResponse } from 'next/server';
import { serverEnv } from '@/lib/env';
export async function POST(request:Request){
 if(request.headers.get('origin')!==requestOrigin(request)!)return NextResponse.json({message:'Forbidden'},{status:403});
 try {
 const reader=request.body?.getReader();if(!reader)return NextResponse.json({message:'Invalid request'},{status:400});
 const chunks:Uint8Array[]=[];let bytes=0,expired=false;
 const deadline=setTimeout(()=>{expired=true;void reader.cancel().catch(()=>{})},1500);
 try {for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>1024){await reader.cancel();return NextResponse.json({message:'Invalid request'},{status:413})}chunks.push(value)}}finally{clearTimeout(deadline)}
 if(expired)return NextResponse.json({message:'Invalid request'},{status:408});
 const payload=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(typeof payload.email!=='string'||payload.email.length>254)return NextResponse.json({message:'Invalid request'},{status:400});
 const result=await fetch(new URL('/auth/artist/resend-activation',serverEnv.apiBaseUrl),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:payload.email}),signal:AbortSignal.timeout(6000),cache:'no-store'});
 return NextResponse.json({message:result.ok?'Request accepted':'Request unavailable'},{status:result.ok?200:result.status===429?429:503,headers:{'Cache-Control':'no-store'}});
 }catch{return NextResponse.json({message:'Request unavailable'},{status:503})}
}
