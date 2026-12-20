import type { SafeEvent } from './telemetry';

/** One writer, finite storage, no recursive logging or retained request objects. */
export class ErrorBuffer {
  private queue: SafeEvent[] = [];
  private bytes = 0;
  private active?: Promise<void>;
  private cooldownUntil = 0;
  private closed = false;
  dropped = 0;
  failures = 0;
  written = 0;
  lastFlushAt: string | null = null;
  constructor(private readonly write: (events: SafeEvent[]) => Promise<void>, private readonly now = Date.now) {}
  add(event: SafeEvent) {
    const size = Buffer.byteLength(JSON.stringify(event));
    if (this.closed || this.now() < this.cooldownUntil || this.queue.length >= 256 || this.bytes + size > 1024 * 1024) { this.dropped++; return; }
    this.queue.push(event); this.bytes += size;
  }
  status() { return { queued: this.queue.length, bytes: this.bytes, dropped: this.dropped, failures: this.failures, written: this.written, lastFlushAt: this.lastFlushAt, cooldown: this.now() < this.cooldownUntil }; }
  flush(): Promise<void> {
    if (this.active) return this.active;
    if (!this.queue.length || this.now() < this.cooldownUntil) return Promise.resolve();
    const batch = this.queue.splice(0, 25);
    this.bytes -= batch.reduce((n, event) => n + Buffer.byteLength(JSON.stringify(event)), 0);
    this.active = Promise.resolve().then(() => this.write(batch)).then(() => {
      this.written += batch.length; this.lastFlushAt = new Date(this.now()).toISOString();
    }).catch(() => {
      this.failures++; this.dropped += batch.length + this.queue.length;
      this.queue = []; this.bytes = 0; this.cooldownUntil = this.now() + 30_000;
    }).finally(() => { this.active = undefined; });
    return this.active;
  }
  async close() {
    this.closed = true;
    // Writer uses actual PostgreSQL statement and Prisma acquisition/transaction limits.
    // Never detach a still-running writer or race it with $disconnect.
    if (this.active) await this.active;
    else await this.flush();
    this.dropped += this.queue.length; this.queue = []; this.bytes = 0;
  }
}
