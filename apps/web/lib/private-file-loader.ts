"use client";

export type PrivateFileRequest = { url: string; token?: string; retainImage?: boolean };
type Entry = { key: string; input: PrivateFileRequest; abort: AbortController; refs: number; started: boolean; url?: string;
  promise: Promise<string>; resolve: (url: string) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout>;
  bytes?: number; idleSince?: number; expiry?: ReturnType<typeof setTimeout> };
const failure = () => new Error("Private file unavailable");
const CACHE_BYTES = 64 * 1024 * 1024, CACHE_ITEMS = 32, CACHE_TTL = 5 * 60_000;
/** Session memory only. Opt-in admin images have a bounded, five-minute idle cache.
 * Revision tokens and PDFs never enter the retained cache. */
export class PrivateFileLoader {
  private active = 0;
  private entries = new Map<string, Entry>();
  private pending: Entry[] = [];
  constructor(private readonly fetcher: typeof fetch = (...args) => fetch(...args),
    private readonly makeUrl = (blob: Blob) => URL.createObjectURL(blob),
    private readonly revokeUrl = (url: string) => URL.revokeObjectURL(url)) {}
  acquire(input: PrivateFileRequest) {
    const key = JSON.stringify([input.url, input.token ?? "", Boolean(input.retainImage && !input.token)]);
    let entry = this.entries.get(key);
    if (entry?.abort.signal.aborted) { this.entries.delete(key); entry = undefined; }
    if (!entry) {
      if (this.entries.size >= 64) this.trimCache(true);
      if (this.entries.size >= 64) return { promise: Promise.reject<string>(failure()), release() {} };
      let resolve!: Entry["resolve"], reject!: Entry["reject"];
      const promise = new Promise<string>((ok, fail) => { resolve = ok; reject = fail; });
      const abort = new AbortController();
      entry = { key, input, abort, refs: 0, started: false, promise, resolve, reject,
        timer: setTimeout(() => abort.abort(), 90_000) };
      const current = entry;
      abort.signal.addEventListener("abort", () => {
        if (!current.started) { this.pending = this.pending.filter(e => e !== current); current.reject(failure()); this.discard(current); }
      }, { once: true });
      this.entries.set(key, entry); this.pending.push(entry);
    }
    clearTimeout(entry.expiry); entry.idleSince = undefined;
    entry.refs++;
    const current = entry; let released = false;
    this.pump();
    return { promise: current.promise, release: () => {
      if (released) return; released = true; current.refs--;
      if (!current.refs) {
        if (current.url && current.bytes !== undefined && current.bytes <= CACHE_BYTES && current.input.retainImage && !current.input.token) {
          current.idleSince = Date.now();
          current.expiry = setTimeout(() => this.discard(current), CACHE_TTL);
          this.trimCache();
        } else { current.abort.abort(); if (current.url) this.discard(current); }
      }
    } };
  }
  /** Clear at admin logout/unmount and document navigation; never persist private media. */
  clear() {
    for (const entry of [...this.entries.values()]) { entry.abort.abort(); this.discard(entry); }
  }
  invalidate(input: PrivateFileRequest) {
    const entry = this.entries.get(JSON.stringify([input.url, input.token ?? "", Boolean(input.retainImage && !input.token)]));
    if (entry) { entry.abort.abort(); this.discard(entry); }
  }
  private trimCache(all = false) {
    const idle = [...this.entries.values()].filter(e => !e.refs && e.url).sort((a, b) => (a.idleSince ?? 0) - (b.idleSince ?? 0));
    let bytes = idle.reduce((sum, e) => sum + (e.bytes ?? 0), 0), count = idle.length;
    for (const entry of idle) {
      if (!all && bytes <= CACHE_BYTES && count <= CACHE_ITEMS) break;
      bytes -= entry.bytes ?? 0; count--; this.discard(entry);
    }
  }
  private discard(entry: Entry) {
    clearTimeout(entry.timer);
    clearTimeout(entry.expiry);
    if (entry.url) { this.revokeUrl(entry.url); entry.url = undefined; }
    if (this.entries.get(entry.key) === entry) this.entries.delete(entry.key);
  }
  private pump() {
    while (this.active < 2 && this.pending.length) {
      const entry = this.pending.shift()!;
      if (entry.abort.signal.aborted) continue;
      entry.started = true; this.active++;
      void this.read(entry).then(blob => {
        if (entry.abort.signal.aborted || !entry.refs) throw failure();
        entry.bytes = blob.type.startsWith("image/") ? blob.size : undefined;
        entry.url = this.makeUrl(blob); clearTimeout(entry.timer); entry.resolve(entry.url);
      }).catch(() => { entry.reject(failure()); this.discard(entry); }).finally(() => { this.active--; this.pump(); });
    }
  }
  private async bytes(response: Response, maximum: number) {
    const length = response.headers.get("content-length");
    if (length && (!/^\d+$/.test(length) || Number(length) > maximum)) { await response.body?.cancel(); throw failure(); }
    const reader = response.body?.getReader(); if (!reader) throw failure();
    const chunks: ArrayBuffer[] = []; let size = 0;
    try { for (;;) { const { done, value } = await reader.read(); if (done) break;
      size += value.byteLength; if (size > maximum) { await reader.cancel(); throw failure(); }
      chunks.push(Uint8Array.from(value).buffer);
    } } finally { reader.releaseLock(); }
    return new Blob(chunks, { type: response.headers.get("content-type")?.split(";")[0] ?? "" });
  }
  private async read(entry: Entry) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await this.fetcher(entry.input.url, {
        method: entry.input.token ? "POST" : "GET", credentials: "same-origin", cache: "no-store",
        signal: AbortSignal.any([entry.abort.signal, AbortSignal.timeout(30_000)]),
        ...(entry.input.token ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: entry.input.token }) } : {}),
      });
      if (response.ok) {
        const type = response.headers.get("content-type")?.split(";")[0];
        if (!type || !/^(image\/(png|jpeg|webp|avif)|application\/pdf)$/.test(type)) { await response.body?.cancel(); throw failure(); }
        return this.bytes(response, 50 * 1024 * 1024);
      }
      if (response.status === 401 || response.status === 403) this.trimCache(true);
      // Retry only the new, allowlisted transient conditions, never every503.
      const raw = await this.bytes(response, 4096); let code: unknown;
      try { code = (JSON.parse(await raw.text()) as { code?: unknown }).code; } catch { /* static failure below */ }
      if (response.status !== 503 || !["PRIVATE_FILE_BUSY", "PRIVATE_FILE_READ_UNAVAILABLE"].includes(String(code)) || attempt === 2) throw failure();
      const header = response.headers.get("retry-after");
      const delay = (header && /^\d{1,2}$/.test(header) ? Math.min(5, Number(header)) * 1000 : 1000) + Math.floor(Math.random() * 250);
      await new Promise<void>((resolve, reject) => {
        const abort = () => { clearTimeout(timer); reject(failure()); };
        const timer = setTimeout(() => { entry.abort.signal.removeEventListener("abort", abort); resolve(); }, delay);
        entry.abort.signal.addEventListener("abort", abort, { once: true });
        if (entry.abort.signal.aborted) abort();
      });
    }
    throw failure();
  }
}
export const privateFiles = new PrivateFileLoader();
if (typeof window !== "undefined") window.addEventListener("pagehide", () => privateFiles.clear());

export function isPrivateSubmissionPath(url: string) {
  try { return /^\/api\/admin\/submissions\/[a-f0-9-]{36}\/files\/([a-f0-9-]{36}|portfolio-pdf)$/.test(new URL(url, "https://private.invalid").pathname); }
  catch { return false; }
}
export function isPrivateSubmissionFile(url: string) {
  try { const parsed = new URL(url, window.location.origin);
    return parsed.origin === window.location.origin && isPrivateSubmissionPath(url) && !parsed.search;
  } catch { return false; }
}
