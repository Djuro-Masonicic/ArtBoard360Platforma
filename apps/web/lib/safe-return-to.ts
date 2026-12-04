/** Login return paths must stay on this origin, including browser URL normalization. */
export function readSafeReturnTo(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("://") || /[\\\u0000-\u001f\u007f]/u.test(path)) return null;
  return path;
}
