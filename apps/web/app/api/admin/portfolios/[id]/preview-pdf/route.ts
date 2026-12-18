import { getAdminSessionToken } from "@/lib/admin-session";
import { serverEnv } from "@/lib/env";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const token = await getAdminSessionToken();
  if (!token) return new Response(null, { status: 401 });
  const { id } = await params;
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) return new Response(null, { status: 404 });
  try {
    const response = await fetch(`${serverEnv.apiBaseUrl}/admin/portfolio-projects/${id}/preview-pdf`, {
      headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
    });
    return new Response(response.body, { status: response.status, headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/json",
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return Response.json({ message: "PDF pregled trenutno nije dostupan. Pokušaj ponovo." }, { status: 502 });
  }
}
