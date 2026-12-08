import { Injectable, type NestMiddleware } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { AllSecureAuditService, isAuditUuid } from "./allsecure-audit.service";

@Injectable()
export class AllSecureAuditMiddleware implements NestMiddleware {
  constructor(private readonly audit: AllSecureAuditService) {}
  use(request: Request, response: Response, next: NextFunction) {
    const started = Date.now(), path = request.originalUrl.split("?")[0]!;
    const matched = /^\/payments\/allsecure\/(?:(?:generator\/)?purchases|premium\/attempts)\/([^/]+)\/(?:debit|retry)$/.exec(path);
    const endpoint = matched && isAuditUuid(matched[1]) ? path : path === "/payments/allsecure/webhook" ? path : "/payments/allsecure/[INVALID_PATH]";
    const operation = path === "/payments/allsecure/webhook" ? "WEBHOOK" : path.endsWith("/retry") ? "CHECKOUT_RETRY" : "CHECKOUT";
    const body = request.body && typeof request.body === "object" ? request.body : {};
    const claimed = matched?.[1] ?? body.merchantTransactionId;
    this.audit.context.run({ correlationId: randomUUID(), identity: {}, token: typeof body.transactionToken === "string" ? body.transactionToken : undefined }, () => {
      void (async () => {
        try {
          const inboundId = await this.audit.record({ direction: "INBOUND", operation, stage: "RECEIVED",
            method: request.method, endpoint, claimedPurchaseId: isAuditUuid(claimed) ? claimed : null,
            requestData: this.audit.payload(body), metadata: {
              ...this.audit.deploymentMetadata() as Record<string, string>,
              signaturePresent: typeof request.headers["x-signature"] === "string",
              deliveryCredentialPresent: typeof request.headers["x-portfolio-delivery"] === "string",
              sessionCredentialPresent: typeof request.headers.authorization === "string",
              transactionTokenPresent: typeof body.transactionToken === "string",
              contentType: this.audit.text(request.headers["content-type"] ?? "", 100),
              requestDate: this.audit.text(String(request.headers["x-date"] ?? request.headers.date ?? ""), 100),
            } }, true);
          const state = this.audit.context.getStore()!;
          state.inboundId = inboundId!;
          let completed = false;
          const complete = (closed: boolean) => {
            if (completed) return;
            completed = true;
            this.audit.context.run(state, () => {
              this.audit.setToken(request.body?.transactionToken);
              void this.audit.record({ direction: "INTERNAL", operation,
              stage: closed ? "CONNECTION_CLOSED" : "HTTP_COMPLETED", method: request.method, endpoint,
              claimedPurchaseId: isAuditUuid(matched?.[1] ?? request.body?.merchantTransactionId) ? (matched?.[1] ?? request.body.merchantTransactionId) : null,
              requestData: this.audit.payload(request.body),
              metadata: {
                transactionTokenPresent: typeof request.body?.transactionToken === "string",
                bodySha256: Buffer.isBuffer((request as Request & { rawBody?: Buffer }).rawBody)
                  ? createHash("sha256").update((request as Request & { rawBody: Buffer }).rawBody).digest("hex") : null,
              },
              httpStatus: response.statusCode, durationMs: Date.now() - started }); });
          };
          response.once("finish", () => complete(false));
          response.once("close", () => complete(!response.writableFinished));
          next();
        } catch {
          response.status(503).json({ statusCode: 503, message: "Evidencija platnog sistema trenutno nije dostupna. Zahtjev nije obrađen." });
        }
      })();
    });
  }
}
