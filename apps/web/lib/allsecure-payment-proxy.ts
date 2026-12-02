import { cookies } from "next/headers";
import { serverEnv } from "@/lib/env";
import { getArtistSessionToken } from "@/lib/artist-session";

export async function proxyAllSecurePayment(
  request: Request,
  id: string,
  product: "portfolio" | "generator" | "premium",
) {

  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)
  ) {
    return new Response(null, { status: 404 });
  }

  // Zahtjev mora doći sa naše stranice.
  if (
    request.headers.get("origin") !== new URL(request.url).origin
  ) {
    return new Response(null, { status: 403 });
  }

  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    ?.trim()
    .toLowerCase();

  if (contentType !== "application/json") {
    return new Response(null, { status: 415 });
  }

  const secret = product !== "portfolio" ? await getArtistSessionToken() : (await cookies())
    .get(`portfolio_delivery_${id}`)
    ?.value;

  if (!secret) {
    return Response.json(
      { message: "Narudžbina nije dostupna u ovom browseru." },
      {
        status: product !== "portfolio" ? 401 : 404,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  // Ograničavamo tijelo zahtjeva prije slanja backendu.
  const reader = request.body?.getReader();

  if (!reader) {
    return new Response(null, { status: 400 });
  }

  const chunks: Uint8Array[] = [];
  let size = 0;

  try {
    for (;;) {
      const next = await reader.read();

      if (next.done) break;

      size += next.value.length;

      if (size > 8192) {
        await reader.cancel();
        return new Response(null, { status: 413 });
      }

      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }

  const body = Buffer.concat(
    chunks.map((chunk) => Buffer.from(chunk)),
  ).toString("utf8");

  let forwardedBody: string;
  try {
    const data: unknown = JSON.parse(body);
    if (!data || typeof data !== "object" || Array.isArray(data) || "returnOrigin" in data) throw Error("Invalid body");
    // Derived from the verified same-origin request, never a browser form value.
    // The API independently checks this against its configured origin allowlist.
    forwardedBody = JSON.stringify({ ...data, returnOrigin: new URL(request.url).origin });
  } catch {
    return Response.json({ message: "Neispravan zahtjev za plaćanje." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const response = await fetch(
      `${serverEnv.apiBaseUrl}/payments/allsecure/${product === "premium" ? `premium/attempts/${id}` : `${product === "generator" ? "generator/" : ""}purchases/${id}`}/debit`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(product !== "portfolio" ? { Authorization: `Bearer ${secret}` } : { "X-Portfolio-Delivery": secret }),
        },
        body: forwardedBody,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(30_000),
      },
    );

    return new Response(await response.arrayBuffer(), {
      status: response.status,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch {
    return Response.json(
      {
        message:
          "Odgovor o naplati nije primljen. " +
          "Provjeri status narudžbine prije ponovnog pokušaja.",
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
