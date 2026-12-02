import { env } from "./env";

export function oneTimePaymentsEnabled(): boolean {
  return env.mockPaymentsEnabled || (env.appEnv !== "production" && env.allsecureSandboxEnabled);
}
