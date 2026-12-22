import { ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { env } from "../../config/env";

type Reader = Pick<Prisma.TransactionClient, "allSecureLog">;

/** Written in the same locked transaction as the attempt reservation. No token or PII. */
export async function reservePaymentEnvironment(tx: Reader, merchantTransactionId: string) {
  await tx.allSecureLog.create({ data: { correlationId: randomUUID(), environment: env.appEnv,
    sandbox: env.allsecureSandboxEnabled, direction: "INTERNAL", operation: "PAYMENT_ENVIRONMENT", stage: "RESERVED",
    metadata: { merchantTransactionId } } });
}

export async function assertPaymentEnvironment(reader: Reader, merchantTransactionId: string) {
  const marker = await reader.allSecureLog.findFirst({ where: { operation: "PAYMENT_ENVIRONMENT", stage: "RESERVED",
    metadata: { path: ["merchantTransactionId"], equals: merchantTransactionId } }, select: { sandbox: true } });
  // Historical sandbox attempts predate these markers. LIVE never assumes their environment.
  if (marker ? marker.sandbox !== env.allsecureSandboxEnabled : env.allsecureLiveEnabled) {
    throw new ConflictException("Transakcija pripada drugom ili nepotvrđenom platnom okruženju. Nova naplata nije poslata.");
  }
}

export async function assertRegistrationEnvironment(reader: Reader, owner: string, referenceUuid: string) {
  const receipt = await reader.allSecureLog.findFirst({ where: { operation: "PAYMENT_RECEIPT", stage: "VERIFIED",
    artistAccountId: owner, gatewayTransactionId: referenceUuid, product: "PREMIUM", statusAfter: "PAID" },
    select: { sandbox: true } });
  if (receipt ? receipt.sandbox !== env.allsecureSandboxEnabled : env.allsecureLiveEnabled) {
    throw new ConflictException("Kartica nema potvrđenu registraciju u ovom platnom okruženju.");
  }
}
