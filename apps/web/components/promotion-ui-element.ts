import { createElement, type CSSProperties, type ReactNode } from "react";

// Only the editor's native controls use this adapter. renderGraphic and exports
// continue to use React's createElement without any UI styling.
export function promotionUiElement(type: Parameters<typeof createElement>[0], props: Record<string, unknown> | null, ...children: ReactNode[]) {
  if (type === "button" && props && !("data-ab-step" in props)) {
    const style = props.style as CSSProperties | undefined;
    const background = String(style?.background ?? style?.backgroundColor ?? "").toLowerCase();
    const outlined = props["data-ab"] === "promo-save" || props["data-ab"] === "promo-redownload" || background !== "#111318";
    const pill = style?.borderRadius === "999px";
    const neutral = ["#111318", "#fff", "#ffffff", "#f3f4f7", "transparent"].includes(background);
    if (pill && neutral) {
      props = { ...props, className: [props.className, outlined ? "ab-cta-secondary" : "ab-cta-primary"].filter(Boolean).join(" ") };
    }
  }
  return createElement(type, props, ...children);
}
