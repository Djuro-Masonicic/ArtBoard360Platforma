import { getArtistSessionToken } from "@/lib/artist-session";
import { serverEnv } from "@/lib/env";

export const maxDuration = 60;
async function proxy(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const path = (await context.params).path ?? [];
  const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  const read = request.method === "GET" && path.length === 0;
  const debit = request.method === "POST" && path.length === 3 && ["premium", "generator"].includes(path[0]!) && uuid.test(path[1]!) && path[2] === "debit";
  const continuation = request.method === "POST" && path.length === 3 && path[0] === "renewal" && uuid.test(path[1]!) && path[2] === "continue";
  const action = request.method === "POST" && path.length === 1 && ["premium", "generator", "renewal", "card-removals"].includes(path[0]!);
  if (!read && !debit && !continuation && !action) return new Response(null, { status: 404 });
  const token = await getArtistSessionToken();
  if (!token) return new Response(null, { status: 401 });
  let body: string | undefined;
  if (!read) {
    const expected = new URL(process.env.SITE_BASE_URL || request.url).origin;
    if (request.headers.get("origin") !== expected || request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403 });
    if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") return new Response(null, { status: 415 });
    const reader = request.body?.getReader();
    if (!reader) return new Response(null, { status: 400 });
    const chunks: Uint8Array[] = []; let size = 0;
    try {
      for (;;) { const next = await reader.read(); if (next.done) break; size += next.value.byteLength;
        if (size > 8192) { await reader.cancel(); return new Response(null, { status: 413 }); } chunks.push(next.value); }
      const data: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!data || typeof data !== "object" || Array.isArray(data) || "returnOrigin" in data) return new Response(null, { status: 400 });
      body = JSON.stringify(debit ? { ...data, returnOrigin: expected } : data);
    } catch { return new Response(null, { status: 400 }); }
    finally { reader.releaseLock(); }
  }
  const upstream = read ? "/artist-subscriptions/live-verification" : debit
    ? `/payments/allsecure/${path[0] === "premium" ? "premium/attempts" : "generator/purchases"}/${path[1]}/debit`
    : continuation ? `/artist-subscriptions/live-verification/renewal/${path[1]}/continue`
    : path[0] === "card-removals" ? "/artist-subscriptions/billing/card-removals" : `/artist-subscriptions/live-verification/${path[0]}`;
  try {
    const response = await fetch(serverEnv.apiBaseUrl + upstream, { method: request.method, body,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, redirect: "error", cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(55000)]) });
    return new Response(await response.text(), { status: response.status, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  } catch { return Response.json({ message: "Odgovor nije potvrđen. Osvježi status prije novog pokušaja; ne ponavljaj uplatu." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
export const GET = proxy;
export const POST = proxy;
