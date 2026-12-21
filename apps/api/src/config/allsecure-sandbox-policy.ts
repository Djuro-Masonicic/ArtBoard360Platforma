/** Payment environment is independent of database/authentication environment.
 * This exception only permits the pinned sandbox; it never enables live charges.
 */
export const ALLSECURE_SANDBOX_ORIGIN = "https://asxgw.paymentsandbox.cloud";
export const VPS_SANDBOX_ACKNOWLEDGEMENT = "sandbox-only-no-real-charges";

export function readVpsAllSecureSandbox(source: NodeJS.ProcessEnv, vps: boolean): boolean {
  const acknowledgement = source.ALLSECURE_VPS_SANDBOX_ACKNOWLEDGEMENT;
  if (acknowledgement === undefined) return false;
  if (!vps || source.NODE_ENV !== "production" || source.APP_ENV !== "production" ||
      acknowledgement !== VPS_SANDBOX_ACKNOWLEDGEMENT || source.ALLSECURE_SANDBOX_ENABLED !== "true" ||
      source.ALLSECURE_API_ORIGIN !== ALLSECURE_SANDBOX_ORIGIN ||
      !["true", "false"].includes(source.PREMIUM_RECURRING_ENABLED ?? "")) {
    throw new Error("Invalid explicit VPS AllSecure sandbox configuration");
  }
  return true;
}
