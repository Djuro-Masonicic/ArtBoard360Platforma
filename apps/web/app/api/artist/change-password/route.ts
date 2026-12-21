import { rejectInvalidRequestOrigin } from "@/lib/request-origin";
import { NextResponse } from "next/server";

import { getArtistSessionToken, setArtistSessionToken } from "@/lib/artist-session";
import { serverEnv } from "@/lib/env";

/**
 * This proxy keeps password changes behind the current HTTP-only artist
 * session, just like the other artist self-service routes.
 */
export async function POST(request: Request) {
  const denied = rejectInvalidRequestOrigin(request);
  if (denied) return denied;
  const token = await getArtistSessionToken();

  if (!token) {
    return NextResponse.json(
      {
        message: "Moras biti prijavljen kao umjetnik.",
      },
      { status: 401 },
    );
  }

  const payload = await request.text();

  const response = await fetch(new URL("/auth/artist/change-password", serverEnv.apiBaseUrl), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: payload,
    cache: "no-store",
  });

  const responseText = await response.text();
  if(response.ok){
    const result=JSON.parse(responseText);
    if(typeof result.token!=='string')return NextResponse.json({message:'Session update unavailable'},{status:503});
    await setArtistSessionToken(result.token);
    return NextResponse.json({success:true,message:result.message},{headers:{'Cache-Control':'no-store'}});
  }

  return new NextResponse(responseText, {
    status: response.status,
    headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/json",
    },
  });
}
