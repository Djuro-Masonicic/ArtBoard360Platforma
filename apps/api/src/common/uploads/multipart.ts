/** VPS-only multipart admission. Existing unset TEST behavior is unchanged. */
import { BadRequestException, ExecutionContext, HttpException, mixin, NestInterceptor, PayloadTooLargeException, RequestTimeoutException, Type } from "@nestjs/common";
import { FileInterceptor as NestFile, FilesInterceptor as NestFiles, FileFieldsInterceptor as NestFields } from "@nestjs/platform-express";
import type { MulterOptions } from "@nestjs/platform-express/multer/interfaces/multer-options.interface";
import type { Request, Response } from "express";
import { finalize } from "rxjs";
import { readDeploymentProfile } from "../../config/deployment-profile";

// Per process, shared by ALL multipart routes, including independent preview guards.
// One admitted request preserves the largest supported 28x10MiB submission while
// leaving room for the native worker and one bounded decoder in the 3GiB API.
let active = 0;
const CANCEL = "artboard-upload-cancel";
const pending = new WeakMap<Request, { callbacks: Set<() => void>; cancel: () => void }>();
function subscribeAbort(req: Request, callback: () => void) {
  let state = pending.get(req);
  if (!state) {
    const callbacks = new Set<() => void>();
    state = { callbacks, cancel: () => { for (const cancel of [...callbacks]) cancel(); } };
    pending.set(req, state); req.once("aborted", state.cancel); req.once(CANCEL, state.cancel);
  }
  const owned = state; owned.callbacks.add(callback);
  return () => { owned.callbacks.delete(callback); if (!owned.callbacks.size) { req.off("aborted", owned.cancel); req.off(CANCEL, owned.cancel); pending.delete(req); } };
}
function storage(): NonNullable<MulterOptions["storage"]> {
  return {
    _handleFile(req: Request, file: Express.Multer.File, callback: (error?: any, info?: Partial<Express.Multer.File>) => void) {
      let chunks: Buffer[] = [], size = 0, ended = false;
      let unsubscribe = () => {};
      const cleanup = () => { unsubscribe(); file.stream.off("data", data); file.stream.off("error", fail); file.stream.off("end", end); };
      const finish = (error?: Error) => { if (ended) return; ended = true; cleanup(); const buffer = error ? undefined : Buffer.concat(chunks, size); chunks = []; callback(error, buffer ? { buffer, size } : undefined); };
      const abort = () => { finish(new BadRequestException("Upload interrupted.")); file.stream.resume(); };
      const data = (chunk: Buffer) => { chunks.push(chunk); size += chunk.length; };
      const fail = (error: Error) => finish(error);
      const end = () => finish();
      unsubscribe = subscribeAbort(req, abort); file.stream.on("data", data); file.stream.once("error", fail); file.stream.once("end", end);
      if (req.aborted) abort();
    },
    _removeFile(_req: Request, file: Express.Multer.File, callback: (error: Error | null) => void) { delete (file as Partial<Express.Multer.File>).buffer; callback(null); },
  };
}
function options(original: MulterOptions, count: number): MulterOptions {
  const limits = original.limits ?? {};
  return { ...original, storage: storage(), limits: { ...limits, files: limits.files ?? count, fields: limits.fields ?? 32, fieldSize: limits.fieldSize ?? 1024 * 1024, parts: limits.parts ?? count + (limits.fields ?? 32) } };
}
function admitted(Base: Type<NestInterceptor>, opts: MulterOptions): Type<NestInterceptor> {
  class Bounded extends Base {
    override async intercept(context: ExecutionContext, next: any) {
      const request = context.switchToHttp().getRequest<Request>(), response = context.switchToHttp().getResponse<Response>();
      // Nest executes endpoint authentication/authorization guards BEFORE this.
      const l = opts.limits!;
      const budget = (l.files! * l.fileSize!) + (l.fields! * l.fieldSize!) + l.parts! * 8192;
      const length = request.headers["content-length"];
      if (length !== undefined && (!/^\d+$/.test(length) || Number(length) > budget)) {
        response.setHeader("Connection", "close"); throw new PayloadTooLargeException("Upload exceeds the supported request size.");
      }
      if (active >= 1) { response.setHeader("Retry-After", "2"); response.setHeader("Connection", "close"); throw new HttpException("Upload capacity is busy. Please retry.", 503); }
      active++;
      let released = false;
      const release = () => { if (!released) { released = true; active--; } };
      let timer: ReturnType<typeof setTimeout> | undefined, abort: () => void = () => {};
      const failure = new Promise<never>((_, reject) => {
        abort = () => reject(new BadRequestException("Upload interrupted."));
        request.once("aborted", abort);
        timer = setTimeout(() => { request.emit(CANCEL); reject(new RequestTimeoutException("Upload deadline exceeded.")); }, 120_000);
        timer.unref();
      });
      const clear = () => { if (timer) clearTimeout(timer); request.off("aborted", abort); };
      try {
        if (request.aborted) throw new BadRequestException("Upload interrupted.");
        const result = await Promise.race([super.intercept(context, next), failure]);
        clear();
        // Retain admission until the controller's work really completes, not just
        // response close: a client disconnect must not multiply active decoders.
        return result.pipe(finalize(release));
      } catch (error) {
        clear(); request.emit(CANCEL); request.unpipe(); request.resume(); release();
        if (!response.headersSent) response.setHeader("Connection", "close");
        throw error;
      }
    }
  }
  return mixin(Bounded);
}
export function FileInterceptor(field: string, original: MulterOptions = {}) {
  if (readDeploymentProfile() !== "vps") return NestFile(field, original);
  const opts = options(original, 1); return admitted(NestFile(field, opts), opts);
}
export function FilesInterceptor(field: string, count: number, original: MulterOptions = {}) {
  if (readDeploymentProfile() !== "vps") return NestFiles(field, count, original);
  const opts = options(original, count); return admitted(NestFiles(field, count, opts), opts);
}
export function FileFieldsInterceptor(fields: { name: string; maxCount?: number }[], original: MulterOptions = {}) {
  if (readDeploymentProfile() !== "vps") return NestFields(fields, original);
  const opts = options(original, fields.reduce((sum, f) => sum + (f.maxCount ?? 1), 0)); return admitted(NestFields(fields, opts), opts);
}
