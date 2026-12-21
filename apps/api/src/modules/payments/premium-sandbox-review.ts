import { allsecureSandboxPaymentsEnabled } from "../../config/payment-availability";
import { env } from "../../config/env";

// Explicit sandbox reviewers can confirm repeated renewals after a successful INITIAL.
// Never use a request-supplied identity or enable this against a live gateway.
const reviewEmails = new Set(["allsecureprovera@gmail.com", "allprovera@gmail.com", "djuromas+test@gmail.com", "djuromas@gmail.com"]);
function sandboxRenewalEnvironmentEnabled() {
  return allsecureSandboxPaymentsEnabled() && env.premiumRecurringEnabled &&
    env.allsecureApiOrigin === "https://asxgw.paymentsandbox.cloud";
}
export function canReviewSandboxRenewal(email: string) {
  return sandboxRenewalEnvironmentEnabled() && reviewEmails.has(email.trim().toLowerCase());
}

export const FIRST_SANDBOX_RENEWAL_DELAY_MS = 30 * 60 * 1000;
export function sandboxFirstRenewalsEnabled() {
  return env.premiumSandboxFirstRenewalEnabled && env.billingWorkerEnabled &&
    sandboxRenewalEnvironmentEnabled();
}

export function firstSandboxRenewalDelayMs() {
  return sandboxFirstRenewalsEnabled() && env.premiumSandboxFirstRenewalImmediate ? 0 : FIRST_SANDBOX_RENEWAL_DELAY_MS;
}
