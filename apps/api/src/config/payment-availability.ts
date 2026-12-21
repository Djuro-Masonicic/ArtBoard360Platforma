import { env } from "./env";

export function allsecureSandboxPaymentsEnabled(): boolean {
  return env.allsecureSandboxEnabled && (env.appEnv !== "production" ||
    (env.runtimePolicy.vps && env.runtimePolicy.allsecureVpsSandboxEnabled));
}

export function oneTimePaymentsEnabled(): boolean {
  return env.mockPaymentsEnabled || allsecureSandboxPaymentsEnabled();
}

export function allsecurePaymentsEnabled(): boolean {
  return env.allsecureLiveVerificationEnabled || allsecureSandboxPaymentsEnabled();
}
