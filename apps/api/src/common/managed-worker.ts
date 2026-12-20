import { emitExisting as emit } from '../observability/telemetry';
type Job = (signal: AbortSignal) => Promise<void>;
const workers = new Set<ManagedWorker>();
/** Synchronous signal barrier: no async hook ordering window for new claims. */
export function stopAcceptingBackgroundWork() { for (const worker of workers) worker.stopAccepting(); }
/** Both Prisma clients wait on this barrier before disconnecting. */
export async function stopBackgroundWorkers() { stopAcceptingBackgroundWork(); await Promise.all([...workers].map(w => w.stop())); }
export class ManagedWorker {
  private timer?: ReturnType<typeof setInterval>;
  private active?: Promise<void>;
  private stopping = false;
  private drain?: Promise<void>;
  private readonly abort = new AbortController();
  constructor(private readonly name: string, private readonly enabled: boolean, private readonly timeoutMs: number) { workers.add(this); }
  get acceptingJobs() { return this.enabled && !this.stopping && !this.abort.signal.aborted; }
  stopAccepting() { this.stopping = true; clearInterval(this.timer); }
  start(intervalMs: number, task: Job) {
    emit('worker.state', { service: 'worker', state: this.enabled ? 'enabled' : 'disabled' });
    if (!this.enabled || this.stopping || this.timer) return;
    this.timer = setInterval(() => { void this.run(task).catch(error => emit('worker.failed', { service: 'worker', error })); }, intervalMs);
    this.timer.unref();
  }
  run(task: Job): Promise<void> {
    if (!this.enabled || this.stopping || this.active) return Promise.resolve();
    this.active = Promise.resolve().then(() => this.acceptingJobs ? task(this.abort.signal) : undefined).finally(() => { this.active = undefined; });
    return this.active;
  }
  stop(): Promise<void> {
    if (this.drain) return this.drain;
    this.stopAccepting();
    emit('worker.state', { service: 'worker', state: 'draining' });
    this.drain = (async () => {
      let deadline: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([(this.active ?? Promise.resolve()).catch(() => {}), new Promise<never>((_, reject) => {
          deadline = setTimeout(() => { this.abort.abort(); reject(new Error("Worker drain timeout")); }, this.timeoutMs);
        })]);
        workers.delete(this); emit('worker.state', { service: 'worker', state: 'stopped' });
      } catch {
        emit('worker.drain.failed', { service: 'worker' });
        throw new Error("Worker drain failed: " + this.name);
      } finally { clearTimeout(deadline); }
    })();
    return this.drain;
  }
}
