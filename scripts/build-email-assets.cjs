// Regenerate email-safe PNGs from the existing ArtBoard vector artwork.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('sharp');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'apps/web/public/email');
const logos = path.join(root, 'apps/web/public/artboard-logo');
const gradient = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="16" viewBox="0 0 1200 16"><defs><linearGradient id="brand" x1="0" x2="1"><stop offset="0%" stop-color="#1673f2"/><stop offset="25%" stop-color="#7447ff"/><stop offset="50%" stop-color="#ff243c"/><stop offset="75%" stop-color="#ff8b20"/><stop offset="100%" stop-color="#ffd32b"/></linearGradient></defs><rect width="1200" height="16" fill="url(#brand)"/></svg>';
(async () => {
  fs.mkdirSync(output, { recursive: true });
  fs.writeFileSync(path.join(output, 'artboard-gradient.svg'), gradient + '\n');
  await Promise.all([
    sharp(path.join(logos, 'ArtBoard-Horizontal-Gradient-Mark-Black-Text.svg'), { density: 144 }).resize({ width: 600 }).png().toFile(path.join(output, 'artboard-logo.png')),
    sharp(path.join(logos, 'ArtBoard-Gradient.svg'), { density: 144 }).resize({ width: 240 }).png().toFile(path.join(output, 'artboard-mark.png')),
    sharp(Buffer.from(gradient)).png().toFile(path.join(output, 'artboard-gradient.png')),
  ]);
  console.log('Generated ArtBoard email logo, mark and continuous gradient.');
})().catch(error => { console.error(error.message); process.exitCode = 1; });
