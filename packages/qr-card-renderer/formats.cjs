const cardFormats = Object.freeze([
  Object.freeze({ id: "standard", label: "Standard", widthMm: 85, heightMm: 55 }),
  Object.freeze({ id: "wide", label: "Izduženi", widthMm: 90, heightMm: 50 }),
]);
function cardDimensions(format = "standard") {
  const selected = cardFormats.find(item => item.id === format);
  if (!selected) throw new Error("Unknown QR card format.");
  const bleedMm = 3, printWidthMm = selected.widthMm + bleedMm * 2, printHeightMm = selected.heightMm + bleedMm * 2;
  return { ...selected, bleedMm, printWidthMm, printHeightMm,
    pngWidth: Math.round(selected.widthMm / 25.4 * 300), pngHeight: Math.round(selected.heightMm / 25.4 * 300),
    printPngWidth: Math.round(printWidthMm / 25.4 * 300), printPngHeight: Math.round(printHeightMm / 25.4 * 300) };
}
module.exports = { cardFormats, cardDimensions };
