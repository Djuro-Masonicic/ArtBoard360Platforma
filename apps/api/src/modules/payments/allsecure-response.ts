export type AllSecureResponse = {
  success: boolean;
  returnType?: string;
  uuid?: string;
  redirectUrl?: string;
  errorCodes?: number[];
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
    errorCodes: gatewayErrorCodes(data),
  };
}

export function gatewayErrorCodes(value: unknown): number[] {
  if (!value || typeof value !== "object") return [];
  const data = value as Record<string, unknown>;
  const errors = Array.isArray(data.errors) ? data.errors : [];
  return [data.errorCode, ...errors.slice(0, 10).flatMap(e => e && typeof e === "object" ? [(e as Record<string, unknown>).code, (e as Record<string, unknown>).errorCode] : [])]
    .filter(v => typeof v === "number" || typeof v === "string" && /^\d{1,6}$/.test(v)).map(Number).filter(Number.isSafeInteger);
}
