import type { MinimalDesign } from "@artboard/portfolio-document-plan";

// Shared by Builder cards, their thumbnails and Detailed Preview.
export const portfolioStylePresets = [
  { id: "MINIMAL", look: "Minimal", label: "Minimal", description: "Čista tipografija i prostor za tvoj rad.", recommended: "A" },
  { id: "ROUNDED", look: "Rounded", label: "Tačke", description: "Meki oblici i naglašeni detalji.", recommended: "B" },
  { id: "GRADIENT", look: "Gradient", label: "Gradijent", description: "ArtBoard boje i izražajna prezentacija.", recommended: "C" },
  { id: "EDITORIAL", look: "Editorial", label: "Editorijal", description: "Urednički raspored i snažna tipografija.", recommended: "G" },
  { id: "CARDS", look: "Cards", label: "Kartice", description: "Pregledan raspored u karticama.", recommended: "D" },
  { id: "BLOCKS", look: "Blocks", label: "Blok", description: "Jasne cjeline i kontrastni blokovi.", recommended: "B" },
] as const;

export function recommendedPortfolioCover(style: MinimalDesign["style"]): MinimalDesign["cover"] {
  return portfolioStylePresets.find(preset => preset.id === style)?.recommended ?? "A";
}
