import { getAdminSessionToken } from "@/lib/admin-session";
import { serverEnv } from "@/lib/env";
export const runtime = "nodejs";
export async function GET(request: Request, context: { params: Promise<{ id: string; fileId: string }> }) {
  const token = await getAdminSessionToken();
  if (!token) return Response.json({ message: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const { id, fileId } = await context.params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !(fileId === "portfolio-pdf" || /^[0-9a-f-]{36}$/.test(fileId))) return new Response(null, { status: 404 });
  let upstream: Response;
  try { upstream = await fetch(new URL(`/artist-submissions/${id}/files/${fileId}`, serverEnv.apiBaseUrl), {
    headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.any([request.signal, AbortSignal.timeout(30_000)]),
  }); } catch { return Response.json({ message: "File temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "private, no-store" } }); }
  const headers = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "sandbox; default-src 'none'" });
  for (const name of ["content-type", "content-length", "content-disposition"]) { const value = upstream.headers.get(name); if (value) headers.set(name, value); }
  const retry = upstream.headers.get("retry-after");
  if (retry && /^[0-9]{1,3}$/.test(retry) && Number(retry) <= 60) headers.set("Retry-After", retry);
  return new Response(upstream.body, { status: upstream.status, headers });
}
