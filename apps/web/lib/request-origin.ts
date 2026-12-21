import { readDeploymentProfile } from "../../api/src/config/deployment-profile";

/** Public authority is configuration, never a client-supplied forwarded header. */
export function requestOrigin(request: Request): string | null {
  try {
    if (readDeploymentProfile() !== "vps") return new URL(request.url).origin;
    const value = process.env.SITE_BASE_URL;
    if (!value || value !== value.trim()) return null;
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/" || url.port) return null;
    return url.origin;
  } catch { return null; }
}

export function invalidRequestOrigin(request: Request, requireOrigin = false): boolean {
  const expected = requestOrigin(request);
  if (!expected || request.headers.get("sec-fetch-site") === "cross-site") return true;
  const origin = request.headers.get("origin");
  // Keep the unset TEST profile's optional-Origin behavior. VPS writes require it.
  if (!origin) return requireOrigin || process.env.ARTBOARD_DEPLOYMENT_PROFILE === "vps";
  return origin !== expected;
}

/** Run before cookie access, body buffering, or upstream side effects. */
export function rejectInvalidRequestOrigin(request: Request): Response | null {
  return invalidRequestOrigin(request)
    ? Response.json({ message: "Nedozvoljen zahtjev." }, { status: 403, headers: { "Cache-Control": "no-store" } })
    : null;
}
