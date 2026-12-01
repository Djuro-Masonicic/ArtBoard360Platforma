import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
  type RawBodyRequest,
} from "@nestjs/common";
import type { Request } from "express";

import { env } from "../../config/env";
import { verifyAllSecureWebhookSignature } from "./allsecure-webhook-signature";

@Injectable()
export class AllSecureWebhookGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const sharedSecret = env.allsecureSharedSecret;

    if (env.nodeEnv === "production" || !env.allsecureSandboxEnabled || !sharedSecret) {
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

    if (!valid) {
      throw new UnauthorizedException("Neispravan AllSecure webhook potpis.");
    }

    return true;
  }
}
