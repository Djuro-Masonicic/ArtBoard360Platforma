import { Injectable } from "@nestjs/common";
import {
  hasNativeBleed,
  usesCover,
  usesAvatar,
  renderCard,
  cardDimensions,
  type CardRenderModel,
} from "@artboard/qr-card-renderer";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import sharp from "sharp";
import { R2StorageService } from "../../storage/r2-storage.service";
import { cardTextOutlines } from "./qr-card.text";

@Injectable()
export class QrCardGenerator {
  constructor(private readonly storage: R2StorageService) {}
  async generate(input: Omit<CardRenderModel, "qrSvg">) {
    const dimensions = cardDimensions(input.config.format);
    const [avatar, cover] = await Promise.all([
      input.avatar && usesAvatar(input.config.templateId)
        ? this.storage.readQrSourceImage(input.avatar)
        : null,
      input.cover && usesCover(input.config.templateId)
        ? this.storage.readQrSourceImage(input.cover)
        : null,
    ]);
    const qrSvg = await QRCode.toString(input.profileUrl, {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 4,
    });
    const metadata = cover && input.config.imageCrop
      ? await sharp(Buffer.from(cover.slice(cover.indexOf(",") + 1), "base64")).metadata()
      : null;
    const coverSize = metadata?.width && metadata.height ? { width: metadata.width, height: metadata.height } : null;
    const model = { ...input, avatar, cover, coverSize, qrSvg };
    const pngs = await Promise.all(
      (["front", "back"] as const).map((side) =>
        sharp(Buffer.from(cardTextOutlines(renderCard(model, side))), {
          density: 144,
        })
          .resize(dimensions.pngWidth, dimensions.pngHeight)
          .withMetadata({ density: 300 })
          .png()
          .toBuffer(),
      ),
    );
    const mm = 72 / 25.4,
      doc = new PDFDocument({
        autoFirstPage: false,
        compress: true,
        info: {
          Title: `${input.config.name} · QR vizit karta`,
          Producer: "ArtBoard",
        },
      }),
      chunks: Buffer[] = [];
    const result = new Promise<Buffer>((resolve, reject) => {
      doc.on("data", (b: Buffer) => chunks.push(b));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
    });
    for (const [index, png] of pngs.entries()) {
      const { widthMm, heightMm, printWidthMm, printHeightMm, bleedMm } = dimensions;
      const trimRight = bleedMm + widthMm, trimBottom = bleedMm + heightMm;
      doc.addPage({ size: [printWidthMm * mm, printHeightMm * mm], margin: 0 });
      // Render native bleed at the selected physical format. Cut guides remain
      // outside the trim and never appear in downloadable PNG artwork.
      const bleed = hasNativeBleed(input.config.templateId)
        ? await sharp(
            Buffer.from(
              cardTextOutlines(
                renderCard(model, index === 0 ? "front" : "back", {
                  mode: "bleed",
                }),
              ),
            ),
            { density: 144 },
          )
            .resize(dimensions.printPngWidth, dimensions.printPngHeight)
            .png()
            .toBuffer()
        : await sharp(png)
            .extend({
              top: Math.floor((dimensions.printPngHeight - dimensions.pngHeight) / 2),
              bottom: Math.ceil((dimensions.printPngHeight - dimensions.pngHeight) / 2),
              left: Math.floor((dimensions.printPngWidth - dimensions.pngWidth) / 2),
              right: Math.ceil((dimensions.printPngWidth - dimensions.pngWidth) / 2),
              extendWith: "copy",
            })
            .png()
            .toBuffer();
      doc.image(bleed, 0, 0, { width: printWidthMm * mm, height: printHeightMm * mm });
      const page = doc.page as any;
      page.dictionary.data.TrimBox = [bleedMm * mm, bleedMm * mm, trimRight * mm, trimBottom * mm];
      page.dictionary.data.BleedBox = [0, 0, printWidthMm * mm, printHeightMm * mm];
      doc.strokeColor("#666666").lineWidth(0.25);
      for (const x of [bleedMm, trimRight]) {
        doc
          .moveTo(x * mm, 0.5 * mm)
          .lineTo(x * mm, 2.5 * mm)
          .stroke();
        doc
          .moveTo(x * mm, (trimBottom + .5) * mm)
          .lineTo(x * mm, (printHeightMm - .5) * mm)
          .stroke();
      }
      for (const y of [bleedMm, trimBottom]) {
        doc
          .moveTo(0.5 * mm, y * mm)
          .lineTo(2.5 * mm, y * mm)
          .stroke();
        doc
          .moveTo((trimRight + .5) * mm, y * mm)
          .lineTo((printWidthMm - .5) * mm, y * mm)
          .stroke();
      }
      doc.link(bleedMm * mm, bleedMm * mm, widthMm * mm, heightMm * mm, input.profileUrl);
    }
    doc.end();
    return { pdf: await result, front: pngs[0]!, back: pngs[1]! };
  }
}
