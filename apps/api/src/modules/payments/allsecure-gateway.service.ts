import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { env } from "../../config/env";
import { createAllSecureSignature } from "./allsecure-signature";
import { AllSecureAuditService } from "./allsecure-audit.service";
import {
  parseAllSecureResponse,
  type AllSecureResponse,
} from "./allsecure-response";

@Injectable()
export class AllSecureGatewayService {
  constructor(private readonly audit: AllSecureAuditService) {}

  assertConfigured(): void {
    this.getConfig();
  }


  async debit(payload: Record<string, unknown>): Promise<AllSecureResponse> {
    return this.audit.run(() => this.sendDebit(payload));
  }

  private async sendDebit(payload: Record<string, unknown>): Promise<AllSecureResponse> {
    const request = this.buildDebitRequest(payload);
    this.audit.setToken(payload.transactionToken);
    const endpoint = new URL("/api/v3/transaction/[REDACTED]/debit", env.allsecureApiOrigin).toString();
    const callbackUrl = this.audit.safeUrl(payload.callbackUrl);
    // Durable audit BEFORE the network call. A logging failure must never cause
    // an unrecorded debit; the existing checkout reservation prevents resubmit.
    await this.audit.record({ direction: "OUTBOUND", operation: "DEBIT", stage: "REQUEST", method: "POST",
      endpoint, callbackUrl, requestData: this.audit.payload(payload), metadata: {
        contentType: request.headers["Content-Type"], requestDate: request.headers.Date,
        authorizationPresent: true, signaturePresent: true,
      } }, true);
    const started = Date.now();
    let httpStatus: number | undefined;

    try {
      const response = await fetch(request.url, {
        method: "POST",
        headers: request.headers,
        body: request.body,
        signal: AbortSignal.timeout(20_000),
        redirect: "error",
      });
      httpStatus = response.status;
      let result: unknown;
      try { result = await response.json(); }
      catch {
        await this.audit.record({ direction: "OUTBOUND", operation: "DEBIT", stage: "RESPONSE", endpoint,
          callbackUrl, httpStatus, durationMs: Date.now() - started, errorCode: "INVALID_GATEWAY_JSON" });
        throw new Error("Invalid gateway JSON");
      }
      await this.audit.record({ direction: "OUTBOUND", operation: "DEBIT", stage: "RESPONSE", endpoint,
        callbackUrl, httpStatus, durationMs: Date.now() - started, responseData: this.audit.payload(result),
        metadata: { contentType: this.audit.text(response.headers.get("content-type") ?? "", 100) },
        gatewayTransactionId: typeof (result as Record<string, unknown> | null)?.uuid === "string" ? this.audit.text((result as Record<string, string>).uuid!, 200) : null });

      if (!response.ok) {
        throw new Error("Unexpected gateway HTTP response");
      }

      return parseAllSecureResponse(result);
    } catch (error) {
      const cause = error instanceof Error ? (error as Error & { cause?: { code?: unknown } }).cause : undefined;
      const networkCode = typeof cause?.code === "string" && /^[A-Z_0-9]{1,60}$/.test(cause.code) ? cause.code : null;
      await this.audit.record({ direction: "OUTBOUND", operation: "DEBIT", stage: "ERROR", endpoint,
        callbackUrl, httpStatus, durationMs: Date.now() - started,
        errorCode: networkCode ?? (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)
          ? "GATEWAY_TIMEOUT" : httpStatus ? "INVALID_GATEWAY_RESPONSE" : "GATEWAY_NETWORK_ERROR") });
      throw new ServiceUnavailableException(
        "Odgovor platnog sistema nije pouzdano primljen. " +
          "Status transakcije treba provjeriti prije ponovnog pokušaja.",
      );
    }
  }

  async status(merchantId: string): Promise<Record<string, unknown>> {
    if (!/^[a-f0-9-]{36}$/i.test(merchantId)) throw new Error("Invalid merchant transaction id");
    return this.audit.run(async () => {
      const c = this.getConfig();
      const requestUri = `/api/v3/status/${encodeURIComponent(c.apiKey)}/getByMerchantTransactionId/${merchantId}`;
      const contentType = "application/json; charset=utf-8", date = new Date().toUTCString();
      const endpoint = "/api/v3/status/[REDACTED]/getByMerchantTransactionId/" + merchantId;
      await this.audit.record({ direction: "OUTBOUND", operation: "STATUS", stage: "REQUEST", method: "GET", endpoint });
      try {
        const r = await fetch(new URL(requestUri, c.origin), { method: "GET", redirect: "error", signal: AbortSignal.timeout(20000), headers: {
          "Content-Type": contentType, Date: date, Authorization: `Basic ${Buffer.from(`${c.username}:${c.password}`).toString("base64")}`,
          "X-Signature": createAllSecureSignature({ method: "GET", requestUri, body: "", contentType, date, sharedSecret: c.sharedSecret }),
        } });
        const data: unknown = await r.json();
        await this.audit.record({ direction: "OUTBOUND", operation: "STATUS", stage: "RESPONSE", method: "GET", endpoint, httpStatus: r.status, responseData: this.audit.payload(data) });
        if (!r.ok || !data || typeof data !== "object" || Array.isArray(data)) throw Error("Invalid status response");
        return data as Record<string, unknown>;
      } catch { throw new ServiceUnavailableException("Status transakcije jos nije pouzdano potvrdjen. Nova naplata nije poslata."); }
    });
  }

  private buildDebitRequest(payload: Record<string, unknown>) {
    const config = this.getConfig();

    const requestUri = `/api/v3/transaction/${encodeURIComponent(config.apiKey)}/debit`;

    const body = JSON.stringify(payload);
    const contentType = "application/json; charset=utf-8";
    const date = new Date().toUTCString();

    const signature = createAllSecureSignature({
      method: "POST",
      requestUri,
      body,
      contentType,
      date,
      sharedSecret: config.sharedSecret,
    });

    const basicAuth = Buffer.from(
      `${config.username}:${config.password}`,
      "utf8",
    ).toString("base64");

    return {
      url: new URL(requestUri, config.origin).toString(),
      body,
      headers: {
        "Content-Type": contentType,
        Date: date,
        Authorization: `Basic ${basicAuth}`,
        "X-Signature": signature,
      },
    };
  }

  private getConfig() {
    if (env.appEnv === "production" || !env.allsecureSandboxEnabled) {
      throw new ServiceUnavailableException(
        "AllSecure testno plaćanje nije uključeno.",
      );
    }

    const origin = env.allsecureApiOrigin?.replace(/\/+$/, "");

    const username = env.allsecureApiUsername;
    const password = env.allsecureApiPassword;
    const apiKey = env.allsecureApiKey;
    const sharedSecret = env.allsecureSharedSecret;

    if (!origin || !username || !password || !apiKey || !sharedSecret) {
      throw new ServiceUnavailableException(
        "AllSecure konfiguracija nije potpuna.",
      );
    }

    if (
      env.allsecureSandboxEnabled &&
      origin !== "https://asxgw.paymentsandbox.cloud"
    ) {
      throw new ServiceUnavailableException(
        "AllSecure testni režim zahtijeva sandbox adresu.",
      );
    }
    return {
      origin,
      username,
      password,
      apiKey,
      sharedSecret,
    };
  }
}
