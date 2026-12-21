// Reproducible public sharing assets, using existing brand vectors and Alcyone.
const fs = require('node:fs'), path = require('node:path');
const { createCanvas, loadImage, GlobalFonts } = require('@napi-rs/canvas');
const sharp = require('sharp');
const root = path.resolve(__dirname, '..');
GlobalFonts.registerFromPath(path.join(root, 'apps/api/assets/portfolio-fonts/Alcyone-Regular.ttf'), 'Alcyone Share');
GlobalFonts.registerFromPath(path.join(root, 'apps/api/assets/portfolio-fonts/Alcyone-Bold.ttf'), 'Alcyone Share');
(async () => {
  const output = path.join(root, 'apps/web/public/social'); fs.mkdirSync(output, { recursive: true });
  for (const studio of [true, false]) {
    const canvas = createCanvas(1200, 630), c = canvas.getContext('2d');
    c.fillStyle = studio ? '#0b0d12' : '#f7f7f9'; c.fillRect(0, 0, 1200, 630);
    const gradient = c.createLinearGradient(0, 0, 1200, 0);
    for (const [offset, color] of [[0,'#1673f2'],[.25,'#7447ff'],[.5,'#ff243c'],[.75,'#ff8b20'],[1,'#ffd32b']]) gradient.addColorStop(offset, color);
    c.strokeStyle = studio ? '#ffffff0b' : '#282a2f08'; c.lineWidth = 44;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(1180, 180, 210 + i * 80, 0, Math.PI * 2); c.stroke(); }
    const logo = studio ? 'artstudio-logo/ArtStudio360-Full-Medium-Color-Light.svg' : 'artboard-logo/ArtBoard-Horizontal-Gradient-Mark-Black-Text.svg';
    const width = studio ? 420 : 570;
    const png = await sharp(path.join(root, 'apps/web/public', logo)).resize({ width }).png().toBuffer();
    const img = await loadImage(png); c.drawImage(img, 80, 100);
    if (studio) { c.fillStyle = '#f7f7f9'; c.font = '700 36px "Alcyone Share"'; c.fillText('Art Studio 360', 80, 280); }
    c.fillStyle = studio ? '#f7f7f9' : '#282a2f'; c.font = '700 44px "Alcyone Share"';
    const lines = studio ? ['Dizajn, umjetnički projekti', 'i digitalni alati.'] : ['Tvoj prostor', 'za umjetnost.'];
    c.fillText(lines[0], 80, 370); c.fillText(lines[1], 80, 428);
    c.font = '400 24px "Alcyone Share"'; c.fillStyle = studio ? '#a7aab5' : '#72798a';
    c.fillText(studio ? 'artstudio360.me' : 'artstudio360.me/artboard', 80, 547);
    c.fillStyle = gradient; c.fillRect(0, 620, 1200, 10);
    fs.writeFileSync(path.join(output, studio ? 'artstudio360.png' : 'artboard.png'), canvas.toBuffer('image/png'));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
