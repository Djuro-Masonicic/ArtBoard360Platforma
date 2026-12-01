import { BadRequestException } from "@nestjs/common";

export type AllSecureWebhookPayload = {
  result: "OK" | "PENDING" | "ERROR";
  merchantTransactionId: string;
  uuid: string;
  transactionType: string;
  amountCents: number;
  currency: "EUR";
};

export function parseAllSecureWebhookPayload(
  value: unknown,
): AllSecureWebhookPayload {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new BadRequestException(
      "Neispravna AllSecure webhook poruka.",
    );
  }

  const data = value as Record<string, unknown>;

  function readString(field: string, maximumLength = 200): string {
    const fieldValue = data[field];

    if (
      typeof fieldValue !== "string" ||
      !fieldValue.trim() ||
      fieldValue.length > maximumLength
    ) {
      throw new BadRequestException(
        `Neispravno webhook polje: ${field}.`,
      );
    }

    return fieldValue;
  }

  const result = readString("result");

  if (
    result !== "OK" &&
    result !== "PENDING" &&
    result !== "ERROR"
  ) {
    throw new BadRequestException(
      "Nepoznat rezultat AllSecure transakcije.",
    );
  }

  const currency = readString("currency", 3);

  if (currency !== "EUR") {
    throw new BadRequestException(
      "Valuta webhook poruke mora biti EUR.",
    );
  }

  const amount = readString("amount", 32);

  if (!/^\d+(?:\.\d{1,3})?$/.test(amount)) {
    throw new BadRequestException("Neispravan iznos.");
  }

  const [whole = "0", fraction = ""] = amount.split(".");

  if (fraction.length === 3 && !fraction.endsWith("0")) {
    throw new BadRequestException(
      "Iznos nije moguće tačno izraziti u centima.",
    );
  }

  const cents =
    BigInt(whole) * 100n +
    BigInt(fraction.padEnd(2, "0").slice(0, 2));

  if (cents > 2_147_483_647n) {
    throw new BadRequestException(
      "Iznos prelazi podržanu vrijednost.",
    );
  }

  return {
    result,
    merchantTransactionId: readString("merchantTransactionId"),
    uuid: readString("uuid"),
    transactionType: readString("transactionType"),
    amountCents: Number(cents),
    currency,
  };
}