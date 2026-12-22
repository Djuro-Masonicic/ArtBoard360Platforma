/** VPS is opt-in; existing staging/development defaults stay compatible. */
import { readAppEnvironment } from "./app-environment";
import { readDeploymentProfile } from "./deployment-profile";
import { readVpsAllSecureSandbox } from "./allsecure-sandbox-policy";
import { readAllSecureLivePolicy } from "./allsecure-live-policy";
export function readRuntimePolicy(source: NodeJS.ProcessEnv) {
  const profile = readDeploymentProfile(source);
  const vps = profile === "vps";
  const allsecure = readAllSecureLivePolicy(source, vps);
  const allsecureVpsSandboxEnabled = readVpsAllSecureSandbox(source, vps);
  const production = readAppEnvironment(source.APP_ENV, source.NODE_ENV) === "production";
  function flag(name: string, fallback: boolean, explicit = false) {
    const value = source[name];
    if (value === undefined && !explicit) return fallback;
    if (value !== "true" && value !== "false") throw new Error(name + " must be explicitly true or false");
    return value === "true";
  }
  const autoSeedAdmin = flag("ADMIN_AUTO_SEED", !production, vps);
  if (production && autoSeedAdmin) throw new Error("Automatic admin bootstrap forbidden in production");
  const shutdownTimeoutMs = Number(source.WORKER_SHUTDOWN_TIMEOUT_MS ?? 30_000);
  if (!Number.isInteger(shutdownTimeoutMs) || shutdownTimeoutMs < 1 || shutdownTimeoutMs > 120_000) throw new Error("Invalid WORKER_SHUTDOWN_TIMEOUT_MS");
  if (vps && shutdownTimeoutMs > 60_000) throw new Error("VPS worker drain must leave headroom inside the 75s container grace");
  if (vps) {
    if (source.APP_ENV !== "production" || source.NODE_ENV !== "production") throw new Error("VPS requires explicit production environments");
    if (source.VPS_RESOURCE_ACKNOWLEDGEMENT !== "dedicated-production-resources") throw new Error("VPS resource acknowledgement required");
    if (source.ADMIN_SEED_EMAIL || source.ADMIN_SEED_PASSWORD) throw new Error("Use explicit admin bootstrap CLI");
    if (source.EMAIL_TEST_RECIPIENT || source.PAYMENT_TEST_COPY_EMAIL) throw new Error("TEST email routing forbidden on VPS");
    if ((!allsecureVpsSandboxEnabled && source.ALLSECURE_SANDBOX_ENABLED === "true") ||
        (!allsecureVpsSandboxEnabled && !allsecure.live && source.BILLING_WORKER_ENABLED === "true") ||
        ["PREMIUM_SANDBOX_FIRST_RENEWAL_ENABLED", "PREMIUM_SANDBOX_FIRST_RENEWAL_IMMEDIATE"].some(k => source[k] === "true")) throw new Error("TEST billing flags forbidden on VPS");
    if (!source.WEB_ORIGIN || !source.SITE_BASE_URL) throw new Error("Explicit public origins required on VPS");
    for (const raw of [source.SITE_BASE_URL, ...source.WEB_ORIGIN.split(",")]) {
      const url = new URL(raw.trim());
      if (url.protocol !== "https:" || url.username || url.password || url.hostname === "localhost") throw new Error("VPS public URLs must use HTTPS");
    }
    if (!source.R2_PRIVATE_PDF_BUCKET_NAME || source.R2_BUCKET_NAME === source.R2_PRIVATE_PDF_BUCKET_NAME) throw new Error("Separate private storage required");
    if ([source.R2_BUCKET_NAME, source.R2_PRIVATE_PDF_BUCKET_NAME].some(n => ["artboard-platform", "artboard-platform-private"].includes(n ?? ""))) throw new Error("Known TEST storage forbidden on VPS");
    if ((source.ADMIN_AUTH_SECRET ?? "").length < 32 || /REPLACE|change-me|dev-admin|example/i.test(source.ADMIN_AUTH_SECRET ?? "")) throw new Error("VPS ADMIN_AUTH_SECRET requires a distinct non-placeholder secret");
  }
  return { vps, allsecureVpsSandboxEnabled, allsecureLiveEnabled: allsecure.live,
    allsecurePaymentsEnabled: allsecure.charges, autoSeedAdmin, shutdownTimeoutMs,
    promotionWorkerEnabled: flag("PROMOTION_WORKER_ENABLED", true, vps),
    portfolioRecoveryWorkerEnabled: flag("PORTFOLIO_RECOVERY_WORKER_ENABLED", true, vps) };
}
