export type CardConfig = {
  name: string;
  contacts: {
    email: string;
    phone: string;
    instagram: string;
    behance: string;
  };
  selectedContacts: Array<"email" | "phone" | "instagram" | "behance">;
  imageId: string;
  format?: "standard" | "wide";
  imageCrop?: { fit: "cover" | "contain"; zoom: number; x: number; y: number };
  templateId:
    | "basic"
    | "artboard"
    | "classic"
    | "no-cover"
    | "portrait"
    | "portrait-artwork";
  variant: "standard" | "branded";
  cardColor: "light" | "dark";
  language: "ME" | "EN";
  backTitle: "profile" | "portfolio";
};
export type CardRenderModel = {
  config: CardConfig;
  profileUrl: string;
  avatar?: string | null;
  cover?: string | null;
  coverSize?: { width: number; height: number } | null;
  qrSvg: string;
  fontCss?: string;
};
export const cardTemplates: ReadonlyArray<{
  id: CardConfig["templateId"];
  label: string;
  provisional: boolean;
}>;
export function usesCover(id: CardConfig["templateId"]): boolean;
export function usesAvatar(id: CardConfig["templateId"]): boolean;
export function supportsBranded(id: CardConfig["templateId"]): boolean;
export function hasNativeBleed(id: CardConfig["templateId"]): boolean;
export const cardFormats: ReadonlyArray<{ id: NonNullable<CardConfig["format"]>; label: string; widthMm: number; heightMm: number }>;
export function cardDimensions(format?: CardConfig["format"]): { id: NonNullable<CardConfig["format"]>; label: string; widthMm: number; heightMm: number; bleedMm: number; printWidthMm: number; printHeightMm: number; pngWidth: number; pngHeight: number; printPngWidth: number; printPngHeight: number };
export function normalizeCardSocialContact(platform: "instagram" | "behance", value: string): string | null;
export function renderCard(
  model: CardRenderModel,
  side: "front" | "back",
  options?: { mode?: "trim" | "bleed"; guides?: boolean },
): string;
