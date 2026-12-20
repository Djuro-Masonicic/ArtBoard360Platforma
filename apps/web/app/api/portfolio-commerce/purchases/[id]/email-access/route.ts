import { invalidRequestOrigin } from "@/lib/request-origin";
import { cookies } from "next/headers";
import { serverEnv } from "@/lib/env";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" };

// Exchange the private fragment from the email for the existing narrowly scoped
// delivery cookie. A GET (including a mail scanner) never downloads a PDF.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) return new Response(null, { status: 404, headers });
  const origin = request.headers.get("origin");
  if ((invalidRequestOrigin(request)) || request.headers.get("sec-fetch-site") === "cross-site") {
    return new Response(null, { status: 403, headers });
  }
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") {
    return new Response(null, { status: 415, headers });
  }
  const reader = request.body?.getReader();
  if (!reader) return new Response(null, { status: 400, headers });
  const chunks: Uint8Array[] = []; let length = 0;
  for (;;) {
    const chunk = await reader.read(); if (chunk.done) break;
    length += chunk.value.length;
    if (length > 512) { await reader.cancel(); return new Response(null, { status: 413, headers }); }
    chunks.push(chunk.value);
  }
  let token: unknown;
  try { token = JSON.parse(Buffer.concat(chunks).toString("utf8")).token; }
  catch { return new Response(null, { status: 400, headers }); }
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) return new Response(null, { status: 404, headers });
  let purchase: { status?: string };
  try {
    const response = await fetch(`${serverEnv.apiBaseUrl}/portfolio-commerce/purchases/${id}`, {
      headers: { "X-Portfolio-Delivery": token }, cache: "no-store", signal: AbortSignal.timeout(15_000),
    });
    if (response.status >= 500) throw new Error("Delivery service unavailable");
    if (!response.ok) return Response.json({ message: "Link je istekao, opozvan ili nije ispravan." }, { status: 404, headers });
    purchase = await response.json();
  } catch {
    return Response.json({ message: "Pristup trenutno nije dostupan. Pokušaj ponovo iz maila." }, { status: 503, headers });
  }
  if (purchase.status !== "PAID") return Response.json({ message: "Plaćanje nije potvrđeno." }, { status: 403, headers });
  (await cookies()).set(`portfolio_delivery_${id}`, token, {
    httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production",
    path: `/api/portfolio-commerce/purchases/${id}`, maxAge: 7 * 86400,
  });
  return Response.json({ available: true }, { headers });
}
