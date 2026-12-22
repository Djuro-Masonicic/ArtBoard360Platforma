import { env } from "./env";
import { ServiceUnavailableException } from "@nestjs/common";

/** STATUS, signed callbacks and DEREGISTER remain available during a payment pause. */
export function allsecureGatewayEnabled(): boolean {
  return (env.allsecureLiveEnabled && env.runtimePolicy.vps && env.runtimePolicy.allsecureLiveEnabled) ||
    (env.allsecureSandboxEnabled && (env.appEnv !== "production" ||
      (env.runtimePolicy.vps && env.runtimePolicy.allsecureVpsSandboxEnabled)));
}

export function allsecurePaymentsEnabled(): boolean {
  return allsecureGatewayEnabled() && env.allsecurePaymentsEnabled;
}

export function requireAllSecurePayments(): void {
  if (!allsecurePaymentsEnabled()) throw new ServiceUnavailableException("Nova plaćanja i obnove trenutno nijesu dostupni.");
}

export function allsecureSandboxPaymentsEnabled(): boolean {
  return env.allsecureSandboxEnabled && allsecurePaymentsEnabled();
}

export function oneTimePaymentsEnabled(): boolean {
  return env.mockPaymentsEnabled || allsecurePaymentsEnabled();
}
