import { env } from "./env";

export function oneTimePaymentsEnabled(): boolean {
  return env.mockPaymentsEnabled || (env.appEnv !== "production" && env.allsecureSandboxEnabled);
}

export function allsecurePaymentsEnabled(): boolean {
  return env.allsecureLiveVerificationEnabled || (env.appEnv !== "production" && env.allsecureSandboxEnabled);
}
