import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readDeploymentProfile } from "../../config/deployment-profile";

/** Signature + isolated full decoder validation; not a malware scan/PDF sanitizer.
 * No new source-image resolution limit is imposed: a universal decoder/pixel
 * policy for originals requires a separate business-limit decision. Existing
 * downstream 40M-pixel normalization limits stay in their original paths.
 */
export async function validateSourceContent(body: Buffer, mimeType: string, declaredSize: number) {
  if (readDeploymentProfile() !== "vps") return;
  if (!Buffer.isBuffer(body) || body.length !== declaredSize || !body.length) throw new BadRequestException("Invalid upload size.");
  if (mimeType === "image/jpg" || mimeType === "image/pjpeg") mimeType = "image/jpeg";
  let matches = false;
  if (mimeType === "image/png") matches = body.length >= 33 && body.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) && body.includes(Buffer.from("IEND"));
  else if (mimeType === "image/jpeg") matches = body.length >= 4 && body[0] === 255 && body[1] === 216 && body.includes(Buffer.from([255,217]));
  else if (mimeType === "image/webp") matches = body.length >= 16 && body.subarray(0,4).toString() === "RIFF" && body.subarray(8,12).toString() === "WEBP" && body.readUInt32LE(4) + 8 <= body.length;
  else if (mimeType === "image/avif") matches = body.length >= 24 && body.subarray(4,8).toString() === "ftyp" && ["avif", "avis"].some(brand => body.subarray(8,Math.min(body.readUInt32BE(0),128)).includes(Buffer.from(brand)));
  else if (mimeType === "application/pdf") matches = body.subarray(0,5).toString() === "%PDF-" && body.subarray(-2048).includes(Buffer.from("%%EOF"));
  if (!matches) throw new BadRequestException("Upload content does not match the declared file type or is incomplete.");
  return decodeContent(body, mimeType);
}

// One native decoder process, no provider/DB environment, no shell and no URLs.
// Resource budgets constrain work, not original resolution or output quality.
let decoding = false;
async function decodeContent(body: Buffer, mime: string): Promise<{ width?: number; height?: number; pages?: number }> {
  if (decoding) throw new ServiceUnavailableException("File validation is busy. Please retry.");
  decoding = true;
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ["--max-old-space-size=64", join(__dirname, "content-worker.js"), mime, String(body.length)], {
        env: { NODE_ENV: "production", HOME: process.env.HOME ?? "/tmp", TZ: "UTC" }, stdio: ["pipe", "pipe", "ignore"], windowsHide: true,
      });
      let result = "", finished = false;
      const stop = () => child.kill("SIGKILL");
      const timer = setTimeout(stop, 30_000);
      const memory = setInterval(() => {
        if (process.platform !== "linux" || !child.pid) return;
        try { const rss = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${child.pid}/status`, "utf8")); if (rss && Number(rss[1]) * 1024 > 512 * 1024 * 1024) stop(); } catch { /* Process may have exited. */ }
      }, 25);
      const terminate = () => stop(); process.once("SIGTERM", terminate);
      const done = (valid: boolean) => {
        if (finished) return; finished = true; clearTimeout(timer); clearInterval(memory); process.off("SIGTERM", terminate);
        if (!valid) { reject(new BadRequestException("The file is damaged, unsupported or cannot be safely decoded.")); return; }
        try { resolve(JSON.parse(result)); } catch { reject(new BadRequestException("The file could not be validated.")); }
      };
      child.stdout.on("data", chunk => { result += chunk.toString(); if (result.length > 2048) stop(); });
      child.once("error", () => done(false)); child.once("close", code => done(code === 0));
      child.stdin.on("error", () => {}); child.stdin.end(body);
    });
  } finally { decoding = false; }
}
