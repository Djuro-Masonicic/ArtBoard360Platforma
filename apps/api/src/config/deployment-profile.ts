/** Only an absent variable preserves the existing TEST/development contract. */
export function readDeploymentProfile(source: NodeJS.ProcessEnv = process.env): "vps" | undefined {
  const value = source.ARTBOARD_DEPLOYMENT_PROFILE;
  if (value === undefined) return undefined;
  if (value !== "vps") throw new Error("Invalid ARTBOARD_DEPLOYMENT_PROFILE; expected exact vps or an unset variable");
  return value;
}
