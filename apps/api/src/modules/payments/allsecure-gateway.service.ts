import { allsecurePaymentsEnabled } from "../../config/payment-availability";
import { LiveVerificationGatewayService } from "./live-verification-gateway.service";
import { Injectable, Optional, ServiceUnavailableException } from "@nestjs/common";
import { env } from "../../config/env";
import { createAllSecureSignature } from "./allsecure-signature";
import { AllSecureAuditService } from "./allsecure-audit.service";
import {
  parseAllSecureResponse,
  type AllSecureResponse,
} from "./allsecure-response";

@Injectable()
export class AllSecureGatewayService {
  constructor(private readonly audit: AllSecureAuditService, @Optional() private readonly live?: LiveVerificationGatewayService) {}

  private async authorizeLive(id: unknown, operation: "DEBIT" | "DEREGISTER" | "STATUS", payload?: Record<string, unknown>) {
    if (!env.allsecureLiveVerificationEnabled) return;
    if (!this.live) throw new ServiceUnavailableException("LIVE boundary unavailable");
    await this.live.authorize(id, operation, payload);
  }

  assertConfigured(): void {
    this.getConfig();
  }


  async debit(payload: Record<string, unknown>): Promise<AllSecureResponse> {
    return this.audit.run(() => this.sendDebit(payload));
  }

  async deregister(payload: { merchantTransactionId: string; referenceUuid: string }): Promise<AllSecureResponse> {
    return this.audit.run(() => this.sendDebit(payload, "DEREGISTER"));
  }

  private async sendDebit(payload: Record<string, unknown>, operation: "DEBIT" | "DEREGISTER" = "DEBIT"): Promise<AllSecureResponse> {
    await this.authorizeLive(payload.merchantTransactionId, operation, payload);
    const request = this.buildDebitRequest(payload, operation);
    this.audit.setToken(payload.transactionToken);
    this.audit.rememberCredentials(request.headers);
    const endpoint = new URL("/api/v3/transaction/[REDACTED]/" + operation.toLowerCase(), env.allsecureApiOrigin).toString();
    const callbackUrl = this.audit.safeUrl(payload.callbackUrl);
    // Durable audit BEFORE the network call. A logging failure must never cause
    // an unrecorded debit; the existing checkout reservation prevents resubmit.
    await this.audit.record({ direction: "OUTBOUND", operation, stage: "REQUEST", method: "POST",
      endpoint, callbackUrl, requestData: this.audit.payload(payload), metadata: {
        auditVersion: 2, requestHeaders: this.audit.headers(request.headers),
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
      const result = await this.readResponse(response, operation, "POST", endpoint, started, callbackUrl);

      if (!response.ok) {
        throw new Error("Unexpected gateway HTTP response");
      }

      return parseAllSecureResponse(result);
    } catch (error) {
      const cause = error instanceof Error ? (error as Error & { cause?: { code?: unknown } }).cause : undefined;
      const networkCode = typeof cause?.code === "string" && /^[A-Z_0-9]{1,60}$/.test(cause.code) ? cause.code : null;
      await this.audit.record({ direction: "OUTBOUND", operation, stage: "ERROR", endpoint,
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
      await this.authorizeLive(merchantId, "STATUS");
      const c = this.getConfig();
      const requestUri = `/api/v3/status/${encodeURIComponent(c.apiKey)}/getByMerchantTransactionId/${merchantId}`;
      const contentType = "application/json; charset=utf-8", date = new Date().toUTCString();
      const endpoint = "/api/v3/status/[REDACTED]/getByMerchantTransactionId/" + merchantId;
      const headers = {
        "Content-Type": contentType, Date: date, Authorization: `Basic ${Buffer.from(`${c.username}:${c.password}`).toString("base64")}`,
        "X-Signature": createAllSecureSignature({ method: "GET", requestUri, body: "", contentType, date, sharedSecret: c.sharedSecret }),
      };
      this.audit.rememberCredentials(headers);
      await this.audit.record({ direction: "OUTBOUND", operation: "STATUS", stage: "REQUEST", method: "GET", endpoint,
        requestData: this.audit.payload({ merchantTransactionId: merchantId }),
        metadata: { auditVersion: 2, requestHeaders: this.audit.headers(headers) } });
      const started = Date.now();
      let httpStatus: number | undefined;
      try {
        const r = await fetch(new URL(requestUri, c.origin), { method: "GET", redirect: "error", signal: AbortSignal.timeout(20000), headers });
        httpStatus = r.status;
        const data = await this.readResponse(r, "STATUS", "GET", endpoint, started);
        if (!r.ok || !data || typeof data !== "object" || Array.isArray(data)) throw Error("Invalid status response");
        return data as Record<string, unknown>;
      } catch (error) {
        const cause = error instanceof Error ? (error as Error & { cause?: { code?: unknown } }).cause : undefined;
        const networkCode = typeof cause?.code === "string" && /^[A-Z_0-9]{1,60}$/.test(cause.code) ? cause.code : null;
        await this.audit.record({ direction: "OUTBOUND", operation: "STATUS", stage: "ERROR", method: "GET", endpoint,
          httpStatus, durationMs: Date.now() - started,
          errorCode: networkCode ?? (error instanceof Error && ["TimeoutError", "AbortError"].includes(error.name)
            ? "GATEWAY_TIMEOUT" : httpStatus ? "INVALID_GATEWAY_RESPONSE" : "GATEWAY_NETWORK_ERROR") });
        throw new ServiceUnavailableException("Status transakcije jos nije pouzdano potvrdjen. Nova naplata nije poslata.");
      }
    });
  }

  private async readResponse(response: Response, operation: string, method: string, endpoint: string, started: number, callbackUrl?: string | null): Promise<unknown> {
    const raw = await response.text();
    let data: unknown, valid = true;
    try { data = JSON.parse(raw); } catch { valid = false; }
    const headers = Object.fromEntries(response.headers.entries());
    this.audit.rememberCredentials(headers);
    await this.audit.record({ direction: "OUTBOUND", operation, stage: "RESPONSE", method, endpoint,
      callbackUrl, httpStatus: response.status, durationMs: Date.now() - started,
      responseData: this.audit.body(raw), errorCode: valid ? null : "INVALID_GATEWAY_JSON",
      metadata: { auditVersion: 2, responseHeaders: this.audit.headers(headers), responseBytes: Buffer.byteLength(raw),
        contentType: this.audit.text(response.headers.get("content-type") ?? "", 100) },
      gatewayTransactionId: data && typeof data === "object" && typeof (data as Record<string, unknown>).uuid === "string"
        ? this.audit.text((data as Record<string, string>).uuid!, 200) : null });
    if (!valid) throw new Error("Invalid gateway JSON");
    return data;
  }

  private buildDebitRequest(payload: Record<string, unknown>, operation: "DEBIT" | "DEREGISTER" = "DEBIT") {
    const config = this.getConfig();

    const requestUri = `/api/v3/transaction/${encodeURIComponent(config.apiKey)}/${operation.toLowerCase()}`;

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
    if (!allsecurePaymentsEnabled()) {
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
