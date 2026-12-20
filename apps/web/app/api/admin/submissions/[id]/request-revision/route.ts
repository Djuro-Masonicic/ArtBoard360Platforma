import { invalidRequestOrigin } from "@/lib/request-origin";
import { NextResponse } from "next/server";
import { getAdminSessionToken } from "@/lib/admin-session";
import { serverEnv } from "@/lib/env";
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (invalidRequestOrigin(request, true)) return NextResponse.json({message:"Nedozvoljen zahtjev."},{status:403});
  const token = await getAdminSessionToken();
  if (!token) return NextResponse.json({message:"Prijavi se kao administrator."},{status:401});
  const {id} = await context.params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) return NextResponse.json({message:"Neispravna prijava."},{status:400});
  const response = await fetch(new URL(`/artist-submissions/${id}/request-revision`,serverEnv.apiBaseUrl),{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${token}`},body:await request.text(),cache:"no-store"});
  return new NextResponse(await response.text(),{status:response.status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
}
