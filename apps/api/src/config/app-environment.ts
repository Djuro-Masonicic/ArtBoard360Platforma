export type AppEnvironment = "development" | "test" | "staging" | "production";

// NODE_ENV controls framework optimizations. APP_ENV controls whether this
// deployment is business production or a public/private test environment.
export function readAppEnvironment(value: string | undefined, nodeEnv: string | undefined): AppEnvironment {
  const name = value?.trim() || (nodeEnv === "production" ? "production" : nodeEnv === "test" ? "test" : "development");
  if (!["development", "test", "staging", "production"].includes(name)) throw new Error("Invalid APP_ENV");
  return name as AppEnvironment;
}

export function sandboxAllowed(appEnv: AppEnvironment, flag: boolean): boolean {
  return appEnv !== "production" && flag;
}
