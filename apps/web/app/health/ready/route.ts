import { serverEnv } from "@/lib/env";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET() {
  try {
    const result = await fetch(new URL("/health/ready", serverEnv.apiBaseUrl), { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(2500) });
    if (result.ok && (await result.json()).status === "ready")
      return Response.json({ status: "ready" }, { headers: { "Cache-Control": "no-store" } });
  } catch { /* Never expose upstream errors or addresses. */ }
  return Response.json({ status: "not-ready" }, { status: 503, headers: { "Cache-Control": "no-store" } });
}
