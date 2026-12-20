import { invalidRequestOrigin } from "@/lib/request-origin";
import { getArtistSessionToken } from "@/lib/artist-session";
import { serverEnv } from "@/lib/env";
import { proxyAllSecurePayment } from "@/lib/allsecure-payment-proxy";

async function proxy(request: Request, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  const attempt = path[0] === "attempts" && uuid.test(path[1] ?? "");
  if (request.method === "POST" && attempt && path.length === 3 && path[2] === "allsecure-payment") return proxyAllSecurePayment(request, path[1]!, "premium");
  const read = request.method === "GET" && (attempt && (path.length === 2 || path.length === 3 && path[2] === "checkout-context") || path.length === 1 && path[0] === "sandbox-renewal"
    || path.length === 2 && path[0] === "card-removals" && uuid.test(path[1] ?? ""));
  const write = request.method === "POST" && path.length === 1 && ["intents", "amount", "sandbox-renewal", "card-removals"].includes(path[0]!);
  if (!read && !write) return new Response(null, { status: 404 });
  if (write && invalidRequestOrigin(request, true)) return new Response(null, { status: 403 });
  const token = await getArtistSessionToken();
  if (!token) return new Response(null, { status: 401 });
  let body: string | undefined;
  if (write) {
    if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return new Response(null, { status: 415 });
    const reader = request.body?.getReader(); if (!reader) return new Response(null, { status: 400 });
    const chunks: Uint8Array[] = []; let bytes = 0;
    try { for (;;) { const r = await reader.read(); if (r.done) break; bytes += r.value.length; if (bytes > 2048) { await reader.cancel(); return new Response(null, { status: 413 }); } chunks.push(r.value); } }
    finally { reader.releaseLock(); }
    body = Buffer.concat(chunks).toString("utf8");
  }
  try {
    const r = await fetch(`${serverEnv.apiBaseUrl}/artist-subscriptions/billing/${path.join("/")}`, {
      method: request.method, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(30000),
    });
    return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" } });
  } catch { return Response.json({ message: "Naplata trenutno nije dostupna. Provjeri status prije novog pokušaja." }, { status: 503 }); }
}
export const GET = proxy;
export const POST = proxy;
