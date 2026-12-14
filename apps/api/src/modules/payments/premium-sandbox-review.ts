import { env } from "../../config/env";

// Bank reviewers can advance one sandbox renewal after each successful INITIAL.
// Never use a request-supplied identity or enable this against a live gateway.
const reviewEmails = new Set(["allsecureprovera@gmail.com", "allprovera@gmail.com"]);
export function canReviewSandboxRenewal(email: string) {
  return env.appEnv !== "production" && env.allsecureSandboxEnabled && env.premiumRecurringEnabled &&
    env.allsecureApiOrigin === "https://asxgw.paymentsandbox.cloud" && reviewEmails.has(email.trim().toLowerCase());
}
