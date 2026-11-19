"use client";

import { useEffect } from "react";

const animatedSections = [
  ".artboard-redesign-hero",
  ".artboard-proof-strip",
  ".artboard-why",
  ".artboard-toolkit",
  ".artboard-community",
  ".artboard-journey",
  ".artboard-verification",
  ".artboard-testimonials",
  ".artboard-opportunities",
  ".artboard-pricing",
  ".artboard-disciplines",
  ".artboard-faq",
].join(",");

export function ArtBoardMotionGuard() {
  useEffect(() => {
    const page = document.querySelector<HTMLElement>(".artboard-platform-page");
    if (!page || !("IntersectionObserver" in window)) return;

    const sections = page.querySelectorAll<HTMLElement>(animatedSections);
    const updatePageVisibility = () => {
      page.dataset.abPageVisible = String(!document.hidden);
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        (entry.target as HTMLElement).dataset.abMotionActive = String(entry.isIntersecting);
      }
    }, { rootMargin: "120px 0px" });

    for (const section of sections) {
      section.dataset.abMotionActive = "false";
      observer.observe(section);
    }
    updatePageVisibility();
    document.addEventListener("visibilitychange", updatePageVisibility);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", updatePageVisibility);
      delete page.dataset.abPageVisible;
      for (const section of sections) delete section.dataset.abMotionActive;
    };
  }, []);

  return null;
}
