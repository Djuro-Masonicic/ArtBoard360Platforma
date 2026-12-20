import sharp from "sharp";
// Executed only as a constrained child. Never log document text or parser errors.
async function main() {
  const mime = process.argv[2] ?? "", length = Number(process.argv[3]);
  if (!Number.isSafeInteger(length) || length < 1) throw Error();
  const chunks: Buffer[] = []; let bytes = 0;
  for await (const piece of process.stdin) { bytes += piece.length; if (bytes > length) throw Error(); chunks.push(piece); }
  if (bytes !== length) throw Error();
  const data = Buffer.concat(chunks, length); chunks.length = 0;
  if (mime === "application/pdf") {
    // PDF.js parses structure/operators; it does not execute embedded PDF JavaScript.
    const load = new Function("return import('pdfjs-dist/legacy/build/pdf.mjs')");
    const pdfjs = await load();
    const task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false,
      useSystemFonts: false, disableFontFace: true, stopAtErrors: true, verbosity: 0 });
    let pdf: any;
    try {
      pdf = await task.promise;
      if (!Number.isSafeInteger(pdf.numPages) || pdf.numPages < 1) throw Error();
      for (let n = 1; n <= pdf.numPages; n++) { const page = await pdf.getPage(n); await page.getOperatorList(); page.cleanup(); }
      return { pages: pdf.numPages };
    } catch (error: any) {
      // Preserve password-protected original-PDF submissions. PDF.js reached a
      // valid encryption dictionary, but cannot inspect encrypted operators.
      // These originals stay private/attachment-only, never image-published.
      if (error?.name === "PasswordException" && [1, 2].includes(error.code)) return { encrypted: true };
      throw error;
    } finally { await task.destroy(); }
  }
  sharp.cache(false); sharp.concurrency(1);
  const input = () => sharp(data, { limitInputPixels: false, sequentialRead: true, failOn: "warning", animated: true });
  const meta = await input().metadata();
  const format = ({ "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp", "image/avif": "heif" } as Record<string, string>)[mime];
  if (!format || meta.format !== format || !meta.width || !meta.height || !Number.isSafeInteger(meta.width * meta.height)) throw Error();
  // stats traverses decoded pixels; metadata alone accepts damaged/truncated inputs.
  await input().stats();
  return { width: meta.width, height: meta.height, pages: meta.pages ?? 1 };
}
if (require.main === module) {
  console.log = console.warn = console.error = () => {}; // Third-party diagnostics may contain user data.
  void main().then(value => { process.stdout.write(JSON.stringify(value)); process.exitCode = 0; }, () => { process.exitCode = 1; });
}
