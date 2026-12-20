import { invalidRequestOrigin } from "@/lib/request-origin";
import { uploadBudgets, withUploadBudget } from "@/lib/upload-admission";
import { getArtistSessionToken } from "@/lib/artist-session";
import { serverEnv } from "@/lib/env";
async function proxy(request: Request, context: { params: Promise<{ action: string }> }) {
  const { action } = await context.params;
  const input = new URL(request.url), imageToken = input.searchParams.get("token");
  const image = action === "preview-page" && request.method === "GET" && /^[a-f0-9]{64}$/.test(imageToken ?? "");
  if (!(request.method === "GET" ? action === "from-profile" || image : ["save", "preview", "live-preview", "detailed-preview", "test-export"].includes(action))) return new Response(null, { status: 404 });
  const origin = request.headers.get("origin"); if (request.method !== "GET" && invalidRequestOrigin(request)) return new Response(null, { status: 403 });
  const token = await getArtistSessionToken(); if (!token) return Response.json({ message: "Prijavi se kao umjetnik." }, { status: 401 });
  return withUploadBudget(request, uploadBudgets.editor, async (request) => {
    const headers = new Headers({ Authorization: `Bearer ${token}` }); const type = request.headers.get("content-type"); if (type) headers.set("Content-Type", type);
    const path = image ? `preview-pages/${imageToken}` : action;
    const query = ["live-preview","detailed-preview"].includes(action) && input.searchParams.get("paged") === "1" ? "?paged=1" : "";
    const result = await fetch(`${serverEnv.apiBaseUrl}/portfolio-projects/editor/${path}${query}`, { method: request.method, headers, cache: "no-store", signal: request.signal, ...(request.method === "POST" ? { body: await request.arrayBuffer() } : {}) });
    const out = new Headers({ "Cache-Control": "private, no-store" }); for (const key of ["Content-Type", "Content-Disposition", "X-Portfolio-Page-Count", "X-Portfolio-Watermarked", "X-Content-Type-Options", "Server-Timing"]) { const value = result.headers.get(key); if (value) out.set(key, value); }
    return new Response(result.body, { status: result.status, headers: out });
  });
}
export const GET = proxy;
export const POST = proxy;
