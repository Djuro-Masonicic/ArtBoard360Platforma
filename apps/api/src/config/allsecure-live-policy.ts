/** Explicit, independent opt-in for real charges. Never inferred from credentials. */
export const ALLSECURE_LIVE_ORIGIN = "https://asxgw.com";
export const VPS_LIVE_ACKNOWLEDGEMENT = "live-real-charges";

export function readAllSecureLivePolicy(source: NodeJS.ProcessEnv, vps: boolean) {
  for (const key of ["ALLSECURE_LIVE_ENABLED", "ALLSECURE_PAYMENTS_ENABLED"]) {
    if (source[key] !== undefined && source[key] !== "true" && source[key] !== "false") {
      throw new Error(`Invalid ${key}; use exact true or false`);
    }
  }
  const live = source.ALLSECURE_LIVE_ENABLED === "true";
  if (!live) {
    if (source.ALLSECURE_VPS_LIVE_ACKNOWLEDGEMENT !== undefined) throw new Error("Unexpected AllSecure LIVE acknowledgement");
    return { live: false, charges: source.ALLSECURE_PAYMENTS_ENABLED !== "false" };
  }
  if (!vps || source.APP_ENV !== "production" || source.NODE_ENV !== "production" ||
      source.ALLSECURE_VPS_LIVE_ACKNOWLEDGEMENT !== VPS_LIVE_ACKNOWLEDGEMENT ||
      source.ALLSECURE_SANDBOX_ENABLED !== "false" || source.ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT !== undefined ||
      source.ALLSECURE_API_ORIGIN !== ALLSECURE_LIVE_ORIGIN ||
      !["true", "false"].includes(source.PREMIUM_RECURRING_ENABLED ?? "") ||
      !["true", "false"].includes(source.BILLING_WORKER_ENABLED ?? "") ||
      ["PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED", "PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE"].some(k => source[k] !== undefined && source[k] !== "false") ||
      source.EMAIL_TEST_RECIPIENT || source.PAYMENT_TEST_COPY_EMAIL ||
      ["ALLSECURE_API_USERNAME", "ALLSECURE_API_PASSWORD", "ALLSECURE_API_KEY", "ALLSECURE_SHARED_SECRET"].some(k => !source[k]?.trim())) {
    throw new Error("Invalid explicit VPS AllSecure LIVE configuration");
  }
  try {
    const site = new URL(source.SITE_BASE_URL ?? "");
    const callback = new URL(source.ALLSECURE_CALLBACK_URL ?? "");
    if (site.protocol !== "https:" || site.username || site.password ||
        callback.origin !== site.origin || callback.username || callback.password || callback.search || callback.hash ||
        callback.pathname !== "/payments/allsecure/webhook") throw Error();
  } catch { throw new Error("AllSecure LIVE requires the public HTTPS webhook on SITE_BASE_URL"); }
  // Loading the LIVE gateway does not itself authorize new charges.
  return { live: true, charges: source.ALLSECURE_PAYMENTS_ENABLED === "true" };
}
