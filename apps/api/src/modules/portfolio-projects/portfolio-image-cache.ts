// Short-lived, bounded memory cache for immutable uploaded image URLs. Preview
// and final export use the same bytes; this never caches entitlement or PDFs.
const images = new Map<string, { bytes: Buffer; expires: number }>();
const pending = new Map<string, Promise<Buffer | null>>();
let total = 0;
export async function cachedPortfolioImage(url: string, load: () => Promise<Buffer | null>) {
  const entry = images.get(url);
  if (entry && entry.expires > Date.now()) { images.delete(url); images.set(url, entry); return entry.bytes; }
  if (entry) { total -= entry.bytes.length; images.delete(url); }
  if (pending.has(url)) return pending.get(url)!;
  const task = load().then(bytes => {
    if (bytes && bytes.length <= 8 * 1024 * 1024) {
      while (images.size && (images.size >= 80 || total + bytes.length > 32 * 1024 * 1024)) {
        const key = images.keys().next().value!; total -= images.get(key)!.bytes.length; images.delete(key);
      }
      images.set(url, { bytes, expires: Date.now() + 30_000 }); total += bytes.length;
    }
    return bytes;
  }).finally(() => pending.delete(url));
  pending.set(url, task); return task;
}
