import { env } from "../../config/env";

// Explicit sandbox reviewers can confirm repeated renewals after a successful INITIAL.
// Never use a request-supplied identity or enable this against a live gateway.
export const sandboxReviewEmails = ["allsecureprovera@gmail.com", "allprovera@gmail.com", "djuromas+test@gmail.com", "djuromas@gmail.com"];
const reviewEmails = new Set(sandboxReviewEmails);
export function canReviewSandboxRenewal(email: string) {
  return env.appEnv !== "production" && env.allsecureSandboxEnabled && env.premiumRecurringEnabled &&
    env.allsecureApiOrigin === "https://asxgw.paymentsandbox.cloud" && reviewEmails.has(email.trim().toLowerCase());
}

export const FIRST_SANDBOX_RENEWAL_DELAY_MS = 30 * 60 * 1000;
export function sandboxFirstRenewalsEnabled() {
  return env.premiumSandboxFirstRenewalEnabled && env.billingWorkerEnabled &&
    canReviewSandboxRenewal("allsecureprovera@gmail.com");
}
