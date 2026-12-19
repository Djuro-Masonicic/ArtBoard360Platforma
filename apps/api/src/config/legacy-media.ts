import media from "./legacy-media-map.json";

/** Read compatibility for immutable exports. Resolves only inventoried originals;
 * never rewrites the stored manifest or accepts a client-provided storage key. */
export function resolveLegacyMediaUrl(value: string): string {
  const mapping: Readonly<Record<string, string>> = media;
  if (Object.hasOwn(mapping, value)) return mapping[value]!;
  if (!value.startsWith("https://")) return value;
  try {
    const url = new URL(value); url.hash = "";
    return Object.hasOwn(mapping, url.href) ? mapping[url.href]! : value;
  } catch { return value; }
}
