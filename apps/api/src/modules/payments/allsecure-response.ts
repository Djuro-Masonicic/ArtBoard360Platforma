export type AllSecureResponse = {
  success: boolean;
  returnType?: string;
  uuid?: string;
  redirectUrl?: string;
};


export function parseAllSecureResponse(
  value: unknown,
): AllSecureResponse {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new Error("Invalid AllSecure response");
  }

  const data = value as Record<string, unknown>;

  if (typeof data.success !== "boolean") {
    throw new Error("Missing AllSecure success field");
  }

  if (
    data.returnType !== undefined &&
    typeof data.returnType !== "string"
  ) {
    throw new Error("Invalid AllSecure returnType");
  }

  if (
    data.uuid !== undefined &&
    (typeof data.uuid !== "string" || !data.uuid.trim() || data.uuid.length > 200)
  ) {
    throw new Error("Invalid AllSecure uuid");
  }

  if (
    data.redirectUrl !== undefined &&
    typeof data.redirectUrl !== "string"
  ) {
    throw new Error("Invalid AllSecure redirectUrl");
  }

  return {
    success: data.success,
    returnType: data.returnType,
    uuid: data.uuid,
    redirectUrl: data.redirectUrl,
  };
}
