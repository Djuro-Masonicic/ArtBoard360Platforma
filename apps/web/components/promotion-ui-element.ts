import { Children, cloneElement, createElement, isValidElement, type CSSProperties, type ReactNode } from "react";

type UiNodeProps = { children?: ReactNode; "data-ab"?: string; "data-ab-layout"?: string };

// Only the editor's native controls use this adapter. renderGraphic and exports
// continue to use React's createElement without any UI styling.
export function promotionUiElement(type: Parameters<typeof createElement>[0], props: Record<string, unknown> | null, ...children: ReactNode[]) {
  if(type==='input'&&props&&typeof props.value==='string'&&(!props.type||props.type==='text')){
    props={...props,maxLength:props.maxLength??180};
  }
  const textStyle = props?.style as CSSProperties | undefined;
  if (props && textStyle && Number(textStyle.fontWeight) > 700) {
    props = { ...props, style: { ...textStyle, fontWeight: 700 } };
  }
  if (type === "main") {
    const index = children.findIndex(child => isValidElement<UiNodeProps>(child) && child.props["data-ab-layout"]);
    const layout = children[index];
    if (index > 0 && isValidElement<UiNodeProps>(layout)) {
      // Keep the step heading with its controls so the live preview starts at
      // the top of the workspace, rather than below a full-width heading.
      const columns = Children.toArray(layout.props.children);
      if (columns.some(child => isValidElement<UiNodeProps>(child) && child.props["data-ab"] === "promo-panel")) {
        const heading = children.slice(0, index);
        return createElement(type, { ...props, "data-ab": "promo-workspace" },
          cloneElement(layout, undefined, ...columns.map(child =>
            isValidElement<UiNodeProps>(child) && child.props["data-ab"] === "promo-panel"
              ? cloneElement(child, undefined, ...heading, ...Children.toArray(child.props.children))
              : child)), ...children.slice(index + 1));
      }
    }
  }
  if (type === "div" && props?.["data-ab"] === "promo-swipe") {
    // Chromium latches wheel/touch gestures to the node under the pointer.
    // Keep that target mounted when a slide replaces its artwork/layout.
    return createElement(type, props, ...children, createElement("div", {
      key: "gesture-surface", className: "promotion-preview-gesture", "aria-hidden": true,
    }));
  }
  if (type === "span" && props && children.length === 0) {
    const style = props.style as CSSProperties | undefined;
    const width = parseFloat(String(style?.width ?? ""));
    const background = String(style?.background ?? "").toLowerCase();
    if (style?.borderRadius === "50%" && width > 0 && width <= 14 && width === parseFloat(String(style.height)) && background.startsWith("#")) {
      const tone = ["#fe171d", "#ec2a30", "#ff3157"].includes(background) ? "red"
        : ["#ffd12e", "#ffd31b", "#ffbd1f"].includes(background) ? "gold" : "blue";
      props = { ...props, className: [props.className, "promotion-ui-dot", `promotion-ui-dot--${tone}`].filter(Boolean).join(" ") };
    }
  }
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
