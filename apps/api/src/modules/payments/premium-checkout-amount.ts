import type { SubscriptionPaymentAttempt } from "@prisma/client";

type Invoice = {
  status: string;
  automaticAttempts: number;
  paidAt: Date | null;
  attempts: Pick<SubscriptionPaymentAttempt, "kind" | "status" | "submittedAt" | "gatewayTransactionId">[];
};

// Inspect ALL invoice attempts. A CREATED recovery attempt must not make an
// already submitted/renewal invoice editable. Prices of sent invoices stay frozen.
export function canReplacePremiumCheckoutInvoice(invoice: Invoice): boolean {
  return invoice.status === "OPEN" && invoice.automaticAttempts === 0 && !invoice.paidAt &&
    invoice.attempts.length > 0 && invoice.attempts.every(attempt =>
      attempt.kind === "INITIAL" && ["CREATED", "ABANDONED"].includes(attempt.status) &&
      !attempt.submittedAt && !attempt.gatewayTransactionId);
}
