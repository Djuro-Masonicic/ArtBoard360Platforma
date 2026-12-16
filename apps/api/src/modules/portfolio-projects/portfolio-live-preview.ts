import { ServiceUnavailableException } from "@nestjs/common";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import PDFDocument from "pdfkit";

// Only screen-sized pixels leave the server. Never include the original PDF,
// image objects, annotations, private storage keys or a clean download URL.
export type PortfolioScreenPreview = {
  version: 1; kind: "portfolio-screen-preview"; watermarked: boolean;
  pageCount: number; pages: { src: string; width: number; height: number }[];
  pageKinds?: string[];
};
let active = 0;
const nativeImport = new Function("url", "return import(url)") as (url: string) => Promise<any>;
const localRequire = createRequire(__filename);
let pdfjs: Promise<any> | undefined;

export async function portfolioScreenPreview(pdf: Buffer, watermarked: boolean, pageKinds?: string[], onlyPages?: number[]) {
  if (active >= 2) throw new ServiceUnavailableException("Pregled se trenutno obrađuje. Pokušaj ponovo.");
  active++;
  let task: any;
  try {
    const renderer = await (pdfjs ??= nativeImport(pathToFileURL(localRequire.resolve("pdfjs-dist/legacy/build/pdf.mjs")).href));
    const base = pathToFileURL(localRequire.resolve("pdfjs-dist/package.json")).href.replace(/package\.json$/, "");
    task = renderer.getDocument({ data: new Uint8Array(pdf), isEvalSupported: false, useSystemFonts: false,
      standardFontDataUrl: base + "standard_fonts/", cMapUrl: base + "cmaps/", cMapPacked: true });
    const document = await task.promise;
    if (document.numPages > 120) throw new ServiceUnavailableException("Dokument ima previše stranica za pregled.");
    const selected=onlyPages ?? Array.from({length:document.numPages},(_,i)=>i+1);
    if(selected.some(n=>!Number.isInteger(n)||n<1||n>document.numPages))throw new ServiceUnavailableException("Stranica pregleda nije dostupna.");
    const result: PortfolioScreenPreview = { version: 1, kind: "portfolio-screen-preview", watermarked,
      pageCount: selected.length, pages: [], ...(pageKinds?.length === document.numPages ? { pageKinds:selected.map(n=>pageKinds![n-1]!) } : {}) };
    let bytes = 0;
    for (const index of selected) {
      const page = await document.getPage(index), original = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(640 / original.width, 920 / original.height) });
      const canvas = createCanvas(Math.min(640, Math.ceil(viewport.width)), Math.min(920, Math.ceil(viewport.height)));
      await page.render({ canvas, canvasContext: canvas.getContext("2d"), viewport, background: "white" }).promise;
      const image = await canvas.encode("jpeg", 68);
      bytes += Math.ceil(image.length * 4 / 3);
      if (bytes > 3_500_000) throw new ServiceUnavailableException("Pregled je prevelik. Smanji broj izabranih stranica.");
      result.pages.push({ src: `data:image/jpeg;base64,${image.toString("base64")}`, width: canvas.width, height: canvas.height });
      page.cleanup();
    }
    return { buffer: Buffer.from(JSON.stringify(result)), pageCount: result.pageCount, count: result.pageCount,
      contentType: "application/json", watermarked };
  } finally {
    try { await task?.destroy(); } finally { active--; }
  }
}

// Compatibility PDF viewers must not receive the source text/images underneath
// a removable watermark layer. Rebuild previews using the baked page pixels.
export async function portfolioWatermarkedPreviewPdf(pdf: Buffer) {
  const rendered = await portfolioScreenPreview(pdf, true);
  const preview: PortfolioScreenPreview = JSON.parse(rendered.buffer.toString());
  const document = new PDFDocument({ autoFirstPage: false, info: { Title: "Portfolio watermarked preview" } });
  const chunks: Buffer[] = [];
  document.on("data", chunk => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => {
    document.on("end", () => resolve(Buffer.concat(chunks))); document.on("error", reject);
  });
  for (const page of preview.pages) {
    document.addPage({ size: [page.width, page.height], margin: 0 });
    document.image(Buffer.from(page.src.split(",")[1]!, "base64"), 0, 0, { width: page.width, height: page.height });
  }
  document.end();
  return finished;
}
