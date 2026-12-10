import { createHash } from "node:crypto";

// Preserve provider-specific JSON fields, but never turn the audit table into
// a credential/card vault. These limits also apply to unauthenticated callbacks.
const REDACTED = "[REDACTED]";
const normalized = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, "");
const sensitive = (key: string) => {
  const name = normalized(key);
  if (["authcode", "authorizationcode"].includes(name)) return false;
  return /password|passwd|secret|token|signature|authorization|cookie|credential|apikey|privatekey|fingerprint|cryptogram|encrypted|cvv|cvc|cavv|cardverification|securitycode|track[12]|magneticstripe|pinblock|expiry|expiration|referenceid|registrationid|portfoliodelivery/.test(name) || name === "pin";
};
const cardNumber = (key: string) => /^(pan|number|cardnumber|creditcardnumber|accountnumber|primaryaccountnumber)$/.test(normalized(key));
const fragments: Record<string, number> = { firstsixdigits: 6, first6: 6, bindigits: 6, bin: 6, lastfourdigits: 4, last4: 4 };

export function sanitizeAllSecureJson(value: unknown, secrets: readonly string[] = []) {
  const known = new Set(secrets.filter(s => s.length >= 4));
  const collect = (item: unknown, depth = 0, budget = { left: 5000 }) => {
    if (--budget.left < 0 || depth > 16 || !item) return;
    if (typeof item === "string" && /^\s*[\[{]/.test(item)) {
      try { collect(JSON.parse(item), depth + 1, budget); } catch { /* invalid embedded JSON is omitted below */ }
      return;
    }
    if (typeof item !== "object") return;
    for (const [key, child] of Object.entries(item).slice(0, 1000)) {
      if (sensitive(key)) {
        for (const v of Array.isArray(child) ? child : [child]) if (typeof v === "string" && v.length >= 4) known.add(v);
      } else collect(child, depth + 1, budget);
    }
  };
  collect(value);
  const text = (input: string) => {
    let result = input;
    for (const secret of [...known].sort((a, b) => b.length - a.length)) result = result.split(secret).join(REDACTED);
    return result.replace(/https?:\/\/[^\s<>"']+/gi, value => {
      try { return new URL(value).origin + "/[REDACTED_PATH_AND_QUERY]"; } catch { return "[INVALID_URL]"; }
    }).replace(/\b(?:Basic|Bearer)\s+[a-z0-9+/=._~-]+/gi, REDACTED)
      .replace(/\b(?:\d[ -]?){12,18}\d\b/g, "[REDACTED_CARD]")
      .replace(/\b((?:cvv|cvc|password|token|secret)\s*[=:]\s*)\S+/gi, "$1[REDACTED]");
  };
  const budget = { nodes: 5000, chars: 256 * 1024 };
  const string = (input: string) => {
    const limit = Math.max(0, Math.min(65536, budget.chars));
    // Redact BEFORE truncation, so a secret crossing the limit cannot leak.
    const clean = text(input);
    const clipped = clean.slice(0, limit);
    budget.chars -= clipped.length;
    return clean.length > limit ? clipped + "[TRUNCATED]" : clipped;
  };
  const visit = (item: unknown, depth = 0, ancestors = new Set<object>()): any => {
    if (--budget.nodes < 0 || budget.chars <= 0) return "[TRUNCATED_LIMIT]";
    if (depth > 16) return "[TRUNCATED_DEPTH]";
    if (item === null || typeof item === "boolean") return item;
    if (typeof item === "string") {
      // Some adapters embed JSON as a string; apply the same field protections.
      if (/^\s*[\[{]/.test(item)) {
        try { return visit(JSON.parse(item), depth + 1, ancestors); } catch { return "[OMITTED_INVALID_JSON_STRING]"; }
      }
      if (/^https?:\/\//i.test(item)) {
        try { const url = new URL(item); return string(url.origin + "/[REDACTED_PATH_AND_QUERY]"); } catch { return "[INVALID_URL]"; }
      }
      return string(item);
    }
    if (typeof item === "number") return /^\d{13,19}$/.test(String(item)) ? "[REDACTED_CARD]" : Number.isFinite(item) ? item : "[INVALID_NUMBER]";
    if (!item || typeof item !== "object") return "[UNSUPPORTED_VALUE]";
    if (ancestors.has(item)) return "[CIRCULAR]";
    const nested = new Set(ancestors).add(item);
    if (Array.isArray(item)) {
      const out = [];
      for (const child of item.slice(0, 1000)) {
        if (budget.nodes <= 0 || budget.chars <= 0) { out.push("[TRUNCATED_LIMIT]"); break; }
        out.push(visit(child, depth + 1, nested));
      }
      if (item.length > 1000) out.push(`[TRUNCATED_ARRAY:${item.length - 1000}]`);
      return out;
    }
    const out = Object.create(null);
    let count = 0;
    for (const [key, child] of Object.entries(item)) {
      if (++count > 1000 || budget.nodes <= 0 || budget.chars <= 0) { out.$auditTruncated = true; break; }
      const safeKey = string(key), name = normalized(key);
      if (sensitive(key)) { out[safeKey] = REDACTED; continue; }
      if (cardNumber(key) && (typeof child === "string" || typeof child === "number")) {
        const digits = String(child).replace(/[ -]/g, "");
        out[safeKey] = /^\d{13,19}$/.test(digits) ? digits.slice(0, 6) + "*".repeat(digits.length - 10) + digits.slice(-4) : REDACTED;
      } else if (fragments[name]) {
        out[safeKey] = typeof child === "string" && new RegExp(`^\\d{${fragments[name]}}$`).test(child) ? child : REDACTED;
      } else out[safeKey] = visit(child, depth + 1, nested);
    }
    return out;
  };
  return visit(value);
}

// Invalid JSON/HTML may contain arbitrary secrets with no recognizable field
// names. Retain a digest and size, never an unstructured payment-body dump.
export function sanitizeAllSecureBody(value: unknown, secrets: readonly string[] = []) {
  if (typeof value !== "string" && !Buffer.isBuffer(value)) return sanitizeAllSecureJson(value ?? null, secrets);
  const body = Buffer.isBuffer(value) ? value : Buffer.from(value as string);
  const text = body.toString("utf8");
  if (!text || text === "OK") return text;
  try { return sanitizeAllSecureJson(JSON.parse(text), secrets); }
  catch { return { body: "[OMITTED_NON_JSON]", byteLength: body.length, bodySha256: createHash("sha256").update(body).digest("hex") }; }
}
