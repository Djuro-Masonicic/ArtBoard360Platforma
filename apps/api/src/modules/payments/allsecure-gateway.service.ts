import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { env } from "../../config/env";
import { createAllSecureSignature } from "./allsecure-signature";
import {
  parseAllSecureResponse,
  type AllSecureResponse,
} from "./allsecure-response";

@Injectable()
export class AllSecureGatewayService {

  assertConfigured(): void {
    this.getConfig();
  }


  async debit(payload: Record<string, unknown>): Promise<AllSecureResponse> {
    const request = this.buildDebitRequest(payload);

    try {
      const response = await fetch(request.url, {
        method: "POST",
        headers: request.headers,
        body: request.body,
        signal: AbortSignal.timeout(20_000),
        redirect: "error",
      });

      if (!response.ok) {
        throw new Error("Unexpected gateway HTTP response");
      }

      const result: unknown = await response.json();
      return parseAllSecureResponse(result);
    } catch {
      throw new ServiceUnavailableException(
        "Odgovor platnog sistema nije pouzdano primljen. " +
          "Status transakcije treba provjeriti prije ponovnog pokušaja.",
      );
    }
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
    if (env.nodeEnv === "production" || !env.allsecureSandboxEnabled) {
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
