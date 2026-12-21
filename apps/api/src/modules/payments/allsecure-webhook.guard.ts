import { allsecurePaymentsEnabled } from "../../config/payment-availability";
import { LiveVerificationGatewayService } from "./live-verification-gateway.service";
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
  type RawBodyRequest,
} from "@nestjs/common";
import type { Request } from "express";
import { createHash } from "node:crypto";

import { env } from "../../config/env";
import { verifyAllSecureWebhookSignature } from "./allsecure-webhook-signature";
import { AllSecureAuditService } from "./allsecure-audit.service";

@Injectable()
export class AllSecureWebhookGuard implements CanActivate {
  constructor(private readonly audit: AllSecureAuditService, @Optional() private readonly live?: LiveVerificationGatewayService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const sharedSecret = env.allsecureSharedSecret;

    if (!allsecurePaymentsEnabled() || !sharedSecret) {
      await this.audit.record({ direction: "INBOUND", operation: "WEBHOOK", stage: "REJECTED", errorCode: "SANDBOX_WEBHOOK_DISABLED", httpStatus: 503 });
      throw new ServiceUnavailableException(
        "AllSecure testni webhook nije konfigurisan.",
      );
    }

    const request = context
      .switchToHttp()
      .getRequest<RawBodyRequest<Request>>();

    const signature = request.headers["x-signature"];
    const date = request.headers["x-date"] ?? request.headers.date;
    const contentType = request.headers["content-type"];
    const body = request.rawBody;

    if (
      typeof signature !== "string" ||
      typeof date !== "string" ||
      typeof contentType !== "string" ||
      !Buffer.isBuffer(body)
    ) {
      this.audit.markSignature(false);
      await this.audit.record({ direction: "INBOUND", operation: "WEBHOOK", stage: "REJECTED", signatureVerified: false,
        errorCode: "MISSING_WEBHOOK_SIGNATURE_HEADERS", httpStatus: 401, requestData: this.audit.payload(request.body) });
      throw new UnauthorizedException("Neispravan AllSecure webhook potpis.");
    }

    const valid = verifyAllSecureWebhookSignature({
      method: request.method,
      requestUri: request.originalUrl,
      body,
      contentType,
      date,
      signature,
      sharedSecret,
    });
    this.audit.markSignature(valid);

    if (!valid) {
      await this.audit.record({ direction: "INBOUND", operation: "WEBHOOK", stage: "REJECTED", signatureVerified: false,
        errorCode: "INVALID_WEBHOOK_SIGNATURE", httpStatus: 401, requestData: this.audit.payload(request.body) });
      throw new UnauthorizedException("Neispravan AllSecure webhook potpis.");
    }

    if (env.allsecureLiveVerificationEnabled) {
      if (!this.live) throw new ServiceUnavailableException("LIVE boundary unavailable");
      let value: Record<string, unknown>;
      try { value = JSON.parse(body.toString("utf8")); } catch { throw new UnauthorizedException("Invalid webhook JSON"); }
      await this.live.authorize(value?.merchantTransactionId, "STATUS");
    }
    await this.audit.record({ direction: "INBOUND", operation: "WEBHOOK", stage: "SIGNATURE_VERIFIED", signatureVerified: true,
      requestData: this.audit.payload(request.body) });
    // Capture the provider's original JSON, before schema parsing/settlement can
    // discard connector-specific fields. Card data and credentials stay masked.
    await this.audit.record({ direction: "INBOUND", operation: "WEBHOOK", stage: "RAW_PAYLOAD", signatureVerified: true,
      requestData: this.audit.body(body), metadata: {
        bodySource: "rawBody", payloadFormat: "sanitized_json", redacted: true,
        byteLength: body.length, bodySha256: createHash("sha256").update(body).digest("hex"),
      } });
    return true;
  }
}
