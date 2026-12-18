// Dedicated 90 × 50 mm layouts. Geometry remains physical: no nonuniform scaling.
const { renderPhysical, label, renderContacts, renderQr, measureText } = require("./physical.cjs");
const brands = require("./basic-brand.cjs");
const W = 960, H = 560, right = 870, bottom = 470;
const stops = '<stop stop-color="#0d74ff"/><stop offset=".35" stop-color="#783cff"/><stop offset=".65" stop-color="#fe171d"/><stop offset="1" stop-color="#ffd31b"/>';
const logo = (id, dark, width = 202.741, height = 44) => brands[dark ? "dark" : "light"].replace(/<svg[^>]*>/,
  `<svg xmlns="http://www.w3.org/2000/svg" data-${id}="logo" x="90" y="90" width="${width}" height="${height}" viewBox="0 0 737.240 160">`);
function wrappedName(name, max) {
  for (let size = 64; size >= 24; size--) {
    const lines = []; let current = "";
    for (const word of name.trim().split(/\s+/u)) {
      if (current && measureText(current + " " + word, size, "Bold", -size * .03) <= max) { current += " " + word; continue; }
      if (current) { lines.push(current); current = ""; }
      for (const char of word) {
        if (current && measureText(current + char, size, "Bold", -size * .03) > max) { lines.push(current); current = ""; }
        current += char;
      }
    }
    if (current || !lines.length) lines.push(current);
    if (lines.length <= 3 || size === 24) return { lines, size };
  }
}
function renderWide(model, side, options = {}) {
  const type = model.config.templateId, clean = type === "no-cover" || type === "portrait";
  const id = ({ "no-cover": "clean", portrait: "profile", "portrait-artwork": "portret" })[type] || type;
  const text = (...args) => label(...args, id);
  return renderPhysical(model, side, options, {
    id, canvas: { width: W, height: H },
    defs: `<clipPath id="wide-avatar"><circle cx="155" cy="315" r="65"/></clipPath><clipPath id="wide-profile-avatar"><circle cx="160" cy="400" r="70"/></clipPath><clipPath id="wide-artboard-avatar"><circle cx="480" cy="${model.config.variant === "branded" ? 202.8 : 216.8}" r="80"/></clipPath><linearGradient id="wide-horizontal" x1="0" x2="1">${stops}</linearGradient><linearGradient id="wide-ring" x1="0" y1="1" x2="1" y2="0">${stops}</linearGradient>`,
    front: ({ c, branded, bg, fg, muted, line, bar, barFill, image, coverImage, caption }) => {
      if (type === "basic" || type === "classic") {
        let body = `<rect data-${id}="cover" width="${W}" height="315" fill="#dce0e9"/>` + coverImage(model.cover, 0, 0, W, 315);
        if (branded) body += `<rect data-${id}="front-brand-band" y="309" width="${W}" height="6" fill="url(#wide-horizontal)"/>`;
        if (type === "basic") {
          body += `<circle data-basic="avatar-ring" cx="155" cy="315" r="71" fill="${bg}"/><circle cx="155" cy="315" r="65" fill="#dce0e9"/>` + image(model.avatar, 90, 250, 130, 130, "wide-avatar");
          const x = 260 + bar + 24;
          return body + `<rect data-basic="divider" x="260" y="366" width="${bar}" height="104" fill="${barFill}"/>`
            + text(caption, x, 385, 20, muted, 700, 3.6, "start", right - x, "front-caption")
            + text(c.name, x, 460.4, 64, fg, 700, -1.92, "start", right - x, "name");
        }
        return body + text(c.language === "EN" ? "ARTBOARD ARTIST CARD" : "ARTBOARD UMJETNIČKA KARTICA", 90, 381.75, 17, fg, 700, 3.06, "start", 780, "front-caption")
          + text(c.name, 90, 459.8, 68, fg, 700, -2.04, "start", 780, "name");
      }
      if (clean) {
        const profile = type === "portrait", x = profile ? 265 : 90;
        let body = logo(id, c.cardColor === "dark", 230.3875, 50);
        if (profile) body += `<circle data-profile="avatar-ring" cx="160" cy="400" r="76" fill="${bg}"/><circle cx="160" cy="400" r="70" fill="#dce0e9"/>` + image(model.avatar, 90, 330, 140, 140, "wide-profile-avatar");
        return body + text(caption, x, profile ? 366 : 373, 20, muted, 700, 3.6, "start", right - x, "front-caption")
          + text(c.name, x, profile ? 443.1 : 458.6, profile ? 66 : 76, fg, 700, profile ? -1.98 : -2.28, "start", right - x, "name");
      }
      if (type === "artboard") {
        const top = branded ? 110.8 : 124.8, center = top + 92;
        let body = `<g data-artboard="cover" opacity=".5">${coverImage(model.cover, 0, 0, W, H)}</g><circle data-artboard="avatar-ring" cx="480" cy="${center}" r="90.5" fill="none" stroke="${branded ? "url(#wide-ring)" : "rgba(255,255,255,.9)"}" stroke-width="3"/><circle cx="480" cy="${center}" r="80" fill="#dce0e9"/>` + image(model.avatar, 400, top + 12, 160, 160, "wide-artboard-avatar");
        body += text(c.language === "EN" ? "ARTBOARD ARTIST CARD" : "ARTBOARD UMJETNIČKA KARTICA", 480, top + 226.15, 17, "rgba(255,255,255,.75)", 700, 3.06, "middle", 780, "front-caption")
          + text(c.name, 480, top + 300.5, 66, "#ffffff", 700, -1.98, "middle", 780, "name");
        if (branded) body += `<rect data-artboard="name-underline" x="420" y="445.2" width="120" height="4" fill="url(#wide-horizontal)"/><rect data-artboard="front-brand-band" y="554" width="${W}" height="6" fill="url(#wide-horizontal)"/>`;
        return body;
      }
      const divider = branded ? 4 : 2.5, x = 90 + divider + 24, max = 440 - divider - 24;
      const { lines, size } = wrappedName(c.name, max), height = 36.4 + lines.length * size, top = bottom - height;
      let body = `<rect data-portret="cover" x="580" width="380" height="${H}" fill="#dce0e9"/>` + coverImage(model.cover, 580, 0, 380, H);
      if (branded) body += `<rect data-portret="photo-divider" x="574" width="6" height="${H}" fill="url(#basic-vertical)"/>`;
      body += `<rect data-portret="divider" x="90" y="${top}" width="${divider}" height="${height}" fill="${branded ? "url(#basic-vertical)" : line}"/>`
        + text(caption, x, top + 16.15, 17, fg, 700, 3.06, "start", max, "front-caption");
      return body + lines.map((value, i) => text(value, x, top + 36.4 + size * .85 + i * size, size, fg, 700, -size * .03, "start", max, "name-line")).join("");
    },
    back: ({ c, bg, fg, muted, contact, line }) => {
      const title = c.backTitle === "portfolio" ? "Portfolio" : c.language === "EN" ? "ArtBoard profile" : "ArtBoard profil";
      if (clean) return renderQr(model, { id, x: 100, y: 149, size: 250, bg, fg })
        + text(c.language === "EN" ? "SCAN" : "SKENIRAJ", 225, 436, 20, line, 700, 4, "middle", 250, "scan")
        + text(c.language === "EN" ? "View my" : "Pogledaj moj", 400, 192.8, 42, fg, 700, -1.05, "start", 480, "back-title")
        + text(title, 400, 239, 42, fg, 700, -1.05, "start", 480, "back-title-line2")
        + renderContacts(c, { id, x: 400, right: 880, bottom: 393, maxHeight: 145.6, gap: 15, muted, contact });
      const branded = c.variant === "branded", divider = type === "classic" || type === "portrait-artwork" && !branded || type === "artboard" && !branded ? 0 : branded ? 4 : 2.5;
      const x = 380 + (divider ? divider + 24 : 0);
      return (branded ? `<rect data-${id}="back-brand-band" y="514" width="${W}" height="46" fill="url(#wide-horizontal)"/>` : "")
        + logo(id, c.cardColor === "dark")
        + text(c.language === "EN" ? "ARTIST CARD" : "UMJETNIČKA KARTICA", right, 117.95, 17, muted, 700, 3.06, "end", 537.259, "back-caption")
        + renderQr(model, { id, x: 90, y: 190, size: 240, bg, fg })
        + text(c.language === "EN" ? "SCAN" : "SKENIRAJ", 210, 465, 20, line, 700, 4, "middle", 240, "scan")
        + (divider ? `<rect data-${id}="divider" x="380" y="190" width="${divider}" height="240" fill="${branded ? "url(#basic-vertical)" : line}"/>` : "")
        + text(c.language === "EN" ? "View my" : "Pogledaj moj", x, 224.2, 38, fg, 700, -.95, "start", right - x, "back-title")
        + text(title, x, 266, 38, fg, 700, -.95, "start", right - x, "back-title-line2")
        + renderContacts(c, { id, x, right, bottom: 430, maxHeight: 136.4, muted, contact });
    },
  });
}
module.exports = { renderWide };
