import { timingSafeEqual } from "node:crypto";
import { createAllSecureSignature } from "./allsecure-signature";

type AllSecureWebhookSignatureInput = {
  method: string;
  requestUri: string;
  body: Buffer;
  contentType: string;
  date: string;
  signature: string;
  sharedSecret: string;
};


export function verifyAllSecureWebhookSignature(
  input: AllSecureWebhookSignatureInput,
  now = Date.now(),
): boolean {
  const timestamp = Date.parse(input.date);

  if (
    !Number.isFinite(timestamp) ||
    !Number.isFinite(now) ||
    Math.abs(now - timestamp) > 60_000
  ) {
    return false;
  }

  if (!input.sharedSecret || input.signature.length !== 88) {
    return false;
  }

  const received = Buffer.from(input.signature, "base64");

  if (
    received.length !== 64 ||
    received.toString("base64") !== input.signature
  ) {
    return false;
  }

  const expectedSignature = createAllSecureSignature({
    method: input.method,
    requestUri: input.requestUri,
    body: input.body,
    contentType: input.contentType,
    date: input.date,
    sharedSecret: input.sharedSecret,
  });

  const expected = Buffer.from(expectedSignature, "base64");

  return timingSafeEqual(received, expected);
}
