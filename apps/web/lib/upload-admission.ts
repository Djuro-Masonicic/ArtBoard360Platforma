import { readDeploymentProfile } from "../../api/src/config/deployment-profile";

const MiB = 1024 * 1024;
// These are aggregate envelopes for the existing API file/field limits, not
// replacement per-file limits. Keep the existing guest 35MiB BFF envelope.
export const uploadBudgets = {
  single: 10 * MiB + 32 * MiB + 33 * 8192,
  opportunity: 5 * MiB + 32 * MiB + 33 * 8192,
  dashboard: 10 * MiB + 64 * 1024 + 2 * 8192,
  editor: 64 * MiB + 128 * 1024 + 65 * 8192,
  guest: 35 * MiB,
} as const;
const key = Symbol.for("artboard.vps.upload-admission.v1");
// Next bundles routes separately. A global symbol shares admission across them.
const globalState = globalThis as typeof globalThis & { [key]?: { active: number } };
class UploadFailure extends Error { constructor(readonly status: number) { super("Upload rejected"); } }

export async function withUploadBudget(request: Request, maximum: number, action: (bounded: Request) => Promise<Response>): Promise<Response> {
  // Preserve the unset Railway/Vercel/TEST contract. Use the same fail-closed
  // canonical parser as API, adapters and one-shot tooling, never trim profiles.
  if (readDeploymentProfile() !== "vps" || request.method === "GET") return action(request);
  const fail = (status: number) => Response.json({ message: status === 503 ? "Upload capacity is busy. Please retry." : "Upload could not be accepted." }, { status, headers: { "Cache-Control": "no-store", "Connection": "close", ...(status === 503 ? { "Retry-After": "2" } : {}) } });
  const length = request.headers.get("content-length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > maximum)) return fail(413);
  const state = globalState[key] ??= { active: 0 };
  if (state.active >= 1) return fail(503);
  if (!request.body) return fail(400);
  state.active++;
  const reader = request.body.getReader(), abort = new AbortController();
  let bytes = 0, timedOut = false, failureStatus = 0;
  const timer = setTimeout(() => { timedOut = true; failureStatus = 408; abort.abort(); void reader.cancel().catch(() => {}); }, 120_000);
  timer.unref();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await reader.read();
        if (timedOut) throw new UploadFailure(408);
        if (next.done) { controller.close(); return; }
        bytes += next.value.byteLength;
        if (bytes > maximum) { failureStatus = 413; void reader.cancel().catch(() => {}); throw new UploadFailure(413); }
        controller.enqueue(next.value);
      } catch (error) { controller.error(error); }
    },
    cancel() { return reader.cancel(); },
  });
  try {
    const bounded = new Request(request.url, { method: request.method, headers: request.headers, body: stream, signal: AbortSignal.any([request.signal, abort.signal]), duplex: "half" } as RequestInit & { duplex: "half" });
    const response = await action(bounded);
    return failureStatus ? fail(failureStatus) : response;
  } catch (error) {
    abort.abort();
    return fail(failureStatus || (error instanceof UploadFailure ? error.status : timedOut ? 408 : request.signal.aborted || error instanceof TypeError || error instanceof SyntaxError ? 400 : 503));
  } finally {
    clearTimeout(timer); void reader.cancel().catch(() => {}); state.active--;
  }
}
