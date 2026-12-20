import { invalidRequestOrigin, requestOrigin } from "@/lib/request-origin";
import { cookies } from "next/headers";
import { serverEnv } from "@/lib/env";
import { getArtistSessionToken } from "@/lib/artist-session";

export async function proxyAllSecurePayment(
  request: Request,
  id: string,
  product: "portfolio" | "generator" | "premium",
  action: "debit" | "retry" = "debit",
) {

  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)
  ) {
    return new Response(null, { status: 404 });
  }

  // Zahtjev mora doći sa naše stranice.
  if (
    invalidRequestOrigin(request, true)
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
    if (action === "retry" && Object.keys(data).length) throw Error("Invalid retry body");
    // Derived from the verified same-origin request, never a browser form value.
    // The API independently checks this against its configured origin allowlist.
    forwardedBody = action === "retry" ? "{}" : JSON.stringify({ ...data, returnOrigin: requestOrigin(request)! });
  } catch {
    return Response.json({ message: "Neispravan zahtjev za plaćanje." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const response = await fetch(
      `${serverEnv.apiBaseUrl}/payments/allsecure/${product === "premium" ? `premium/attempts/${id}` : `${product === "generator" ? "generator/" : ""}purchases/${id}`}/${action}`,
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

    if (action === "retry" && response.ok) {
      const data = await response.json();
      if (!/^[a-f0-9-]{36}$/i.test(data.id) || (product === "portfolio" && !/^[a-f0-9]{64}$/.test(data.deliverySecret))) throw Error("Invalid retry response");
      if (product === "portfolio") (await cookies()).set(`portfolio_delivery_${data.id}`, data.deliverySecret, {
        httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production",
        path: `/api/portfolio-commerce/purchases/${data.id}`, maxAge: 7 * 86400,
      });
      // The renewed capability is server-to-server only, never client JSON.
      return Response.json({ id: data.id, status: data.status, amountCents: data.amountCents, allsecureStarted: data.allsecureStarted }, {
        headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" },
      });
    }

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
        message: action === "retry" ? "Priprema ponovnog pokušaja nije potvrđena. Osvježi stranicu i pokušaj ponovo; nova uplata nije poslata ovim zahtjevom."
          : "Odgovor o naplati nije primljen. Provjeri status narudžbine prije ponovnog pokušaja.",
      },
      {
        status: 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
