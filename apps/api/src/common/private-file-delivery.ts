import type { Response } from "express";
import { PrivateFileError } from "./private-file-errors";

type Waiter = { start: () => void; cancel: () => void };
/** FIFO waiters contain callbacks only: no DB reads, R2 reads or file buffers. */
export class PrivateFileQueue {
  private active = 0;
  private pending: Waiter[] = [];
  constructor(private readonly capacity = 2, private readonly maximumWaiting = 32, private readonly waitMs = 4_000) {}
  acquire(signal: AbortSignal): Promise<() => void> {
    if (signal.aborted) return Promise.reject(signal.reason);
    if (this.active < this.capacity && !this.pending.length) return Promise.resolve(this.slot());
    if (this.pending.length >= this.maximumWaiting) return Promise.reject(new PrivateFileError("PRIVATE_FILE_BUSY"));
    return new Promise((resolve, reject) => {
      let done = false;
      const clear = () => { clearTimeout(timer); signal.removeEventListener("abort", waiter.cancel); };
      const waiter: Waiter = {
        start: () => { if (done) return; done = true; clear(); resolve(this.slot()); },
        cancel: () => { if (done) return; done = true; clear(); this.pending = this.pending.filter(w => w !== waiter); reject(signal.reason); },
      };
      const timer = setTimeout(() => {
        if (done) return; done = true; clear(); this.pending = this.pending.filter(w => w !== waiter);
        reject(new PrivateFileError("PRIVATE_FILE_BUSY"));
      }, this.waitMs);
      timer.unref();
      this.pending.push(waiter);
      signal.addEventListener("abort", waiter.cancel, { once: true });
      if (signal.aborted) waiter.cancel();
    });
  }
  private slot() {
    this.active++;
    let released = false;
    return () => {
      if (released) return; released = true; this.active--;
      this.pending.shift()?.start();
    };
  }
}

const queue = new PrivateFileQueue();
/** Overall deadline includes queueing, reading and slow-consumer delivery. */
export async function deliverPrivateFile(response: Response, load: (signal: AbortSignal) => Promise<{ body: Buffer; mimeType: string }>, admission = queue, deadlineMs = 27_000) {
  const abort = new AbortController();
  let closed = response.destroyed, loaded = false, release: (() => void) | undefined;
  const cleanup = () => { clearTimeout(timer); response.off("finish", finish); response.off("close", close); };
  const free = () => { release?.(); release = undefined; cleanup(); };
  const finish = () => free();
  const close = () => { closed = true; abort.abort(new Error("Private delivery cancelled")); if (loaded) free(); };
  const timer = setTimeout(() => {
    abort.abort(new PrivateFileError("PRIVATE_FILE_READ_UNAVAILABLE"));
    // Before headers, the load's rejection is handled by the normal HTTP filter.
    // After send(), destroy the slow socket. Never release an outstanding load.
    if (loaded) response.destroy();
  }, deadlineMs);
  timer.unref();
  response.once("finish", finish); response.once("close", close);
  if (closed) abort.abort(new Error("Private delivery cancelled"));
  try {
    release = await admission.acquire(abort.signal);
    if (closed) { free(); return response; }
    const file = await load(abort.signal); loaded = true;
    if (closed) { free(); return response; }
    if (abort.signal.aborted) throw new PrivateFileError("PRIVATE_FILE_READ_UNAVAILABLE");
    response.setHeader("Content-Type", file.mimeType);
    response.setHeader("Content-Length", String(file.body.length));
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
    response.setHeader("Referrer-Policy", "no-referrer");
    if (file.mimeType === "application/pdf") response.setHeader("Content-Disposition", 'attachment; filename="portfolio.pdf"');
    return response.send(file.body);
  } catch (error) {
    free();
    if (closed) return response;
    if (error instanceof PrivateFileError && ["PRIVATE_FILE_BUSY", "PRIVATE_FILE_READ_UNAVAILABLE"].includes(error.code)) response.setHeader("Retry-After", "2");
    throw error;
  }
}
