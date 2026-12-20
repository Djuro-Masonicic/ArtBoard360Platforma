import { BadRequestException } from "@nestjs/common";
import { readDeploymentProfile } from "../../config/deployment-profile";

/** Byte-signature validation only; not a decoder, malware scan or PDF sanitizer.
 * No new source-image resolution limit is imposed: a universal decoder/pixel
 * policy for originals requires a separate business-limit decision. Existing
 * downstream 40M-pixel normalization limits stay in their original paths.
 */
export async function validateSourceContent(body: Buffer, mimeType: string, declaredSize: number) {
  if (readDeploymentProfile() !== "vps") return;
  if (!Buffer.isBuffer(body) || body.length !== declaredSize || !body.length) throw new BadRequestException("Invalid upload size.");
  let matches = false;
  if (mimeType === "image/png") matches = body.length >= 33 && body.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && body.includes(Buffer.from("IEND"));
  else if (mimeType === "image/jpeg") matches = body.length >= 4 && body[0] === 255 && body[1] === 216 && body.includes(Buffer.from([255,217]));
  else if (mimeType === "image/webp") matches = body.length >= 16 && body.subarray(0,4).toString() === "RIFF" && body.subarray(8,12).toString() === "WEBP" && body.readUInt32LE(4) + 8 <= body.length;
  else if (mimeType === "image/avif") matches = body.length >= 24 && body.subarray(4,8).toString() === "ftyp" && ["avif", "avis"].some(brand => body.subarray(8,Math.min(body.readUInt32BE(0),128)).includes(Buffer.from(brand)));
  else if (mimeType === "application/pdf") matches = body.subarray(0,5).toString() === "%PDF-" && body.subarray(-2048).includes(Buffer.from("%%EOF"));
  if (!matches) throw new BadRequestException("Upload content does not match the declared file type or is incomplete.");
}
