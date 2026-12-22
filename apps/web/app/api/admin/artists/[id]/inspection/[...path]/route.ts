import { NextResponse } from 'next/server';
import { getAdminSessionToken } from '@/lib/admin-session';
import { serverEnv } from '@/lib/env';
export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string;path:string[]}>}) {
  const {id,path}=await params;
  const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow, noarchive'};
  if(!/^[a-f0-9-]{36}$/i.test(id)||!(path.length===1&&['profile','dashboard'].includes(path[0]!)||path.length===2&&path[0]==='portfolio'&&/^[a-f0-9-]{36}$/i.test(path[1]!)))return NextResponse.json({message:'Nepostojeći pregled.'},{status:404,headers});
  const token=await getAdminSessionToken();
  // Forward an absent token as well: the API records the denied support access.
  const url=new URL(`/admin/artists/${id}/inspection/${path.map(encodeURIComponent).join('/')}`,serverEnv.apiBaseUrl);
  const page=new URL(request.url).searchParams.get('page');if(page)url.searchParams.set('page',page);
  try {
    const response=await fetch(url,{headers:token?{Authorization:`Bearer ${token}`}:{},cache:'no-store',signal:AbortSignal.any([request.signal,AbortSignal.timeout(20000)])});
    return new NextResponse(await response.text(),{status:response.status,headers:{...headers,'Content-Type':'application/json'}});
  } catch {
    return NextResponse.json({message:'Administratorski pregled trenutno nije dostupan.'},{status:503,headers});
  }
}
