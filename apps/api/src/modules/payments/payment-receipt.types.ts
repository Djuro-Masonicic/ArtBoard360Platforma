// Public JSON contract shared by the API, browser and receipt presentation.
// Keep this file dependency-free: importing it must not require Prisma or env.
export type PaymentReceiptProduct = "PORTFOLIO" | "CV" | "GENERATOR_PACK" | "PREMIUM";

export type PaymentReceipt = {
  orderId: string; status: "PAID" | "FAILED"; amountCents: number; currency: "EUR";
  receivedAt: string; cardBrand: string | null; last4: string | null;
  product: PaymentReceiptProduct | null; transactionId: string | null; first6: string | null;
  authorizationCode: string | null; responseCode: string | null; responseDescription: string | null; sandbox: boolean;
  merchantName: string; merchantAddress: string; merchantTaxId: string;
};
