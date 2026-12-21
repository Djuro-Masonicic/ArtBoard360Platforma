export const ALLSECURE_LIVE_ORIGIN = "https://asxgw.com";
export const LIVE_VERIFICATION_AMOUNT_CENTS = 200;

/** Explicit, restricted LIVE verification, never a staging-to-production fallback. */
export function readLiveVerification(source: NodeJS.ProcessEnv) {
  const raw = source.ALLSECURE_LIVE_VERIFICATION_ENABLED;
  if (raw !== undefined && raw !== "true" && raw !== "false") throw Error("Invalid ALLSECURE_LIVE_VERIFICATION_ENABLED");
  if (raw !== "true") return { enabled: false, emails: [] as string[] };
  if (source.ALLSECURE_API_ORIGIN !== ALLSECURE_LIVE_ORIGIN || source.ALLSECURE_SANDBOX_ENABLED !== "false" ||
      source.PREMIUM_RECURRING_ENABLED !== "true" || source.BILLING_WORKER_ENABLED !== "false" ||
      ["PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED", "PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE"].some(k => source[k] === "true") ||
      source.EMAIL_TEST_RECIPIENT || source.PAYMENT_TEST_COPY_EMAIL) throw Error("Unsafe LIVE verification configuration");
  const emails = (source.ALLSECURE_LIVE_VERIFICATION_EMAILS ?? "").split(",").map(x => x.trim().toLowerCase());
  if (!emails.length || emails.length > 10 || emails.some(x => !/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(x))) throw Error("Explicit LIVE verification accounts required");
  for (const name of ["ALLSECURE_API_USERNAME", "ALLSECURE_API_PASSWORD", "ALLSECURE_API_KEY", "ALLSECURE_SHARED_SECRET"]) {
    if (!source[name]?.trim()) throw Error("Missing LIVE verification gateway configuration");
  }
  return { enabled: true, emails: [...new Set(emails)] };
}
