// Local, reproducible favicon/touch-icon fallbacks from the approved brand marks.
const fs = require('node:fs'), path = require('node:path'), sharp = require('sharp');
const root = path.resolve(__dirname, '../apps/web/public');
(async () => {
  fs.mkdirSync(path.join(root, 'icons'), { recursive: true });
  for (const [name, vector] of [['artboard', 'artboard-logo/ArtBoard-Baza-Gradient.svg'], ['artstudio360', 'artstudio-logo/ArtStudio360-Mark-Color.svg']]) {
    for (const size of [32, 180]) {
      await sharp(path.join(root, vector)).resize(size, size, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 } })
        .png().toFile(path.join(root, 'icons', `${name}-${size}.png`));
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
