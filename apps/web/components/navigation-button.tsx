"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { UiLoadingOverlay } from "./ui-loading-overlay";

import { ArtBoardTransitionButton } from "@/components/artboard-transition-link";
import { shouldOpenArtBoardInNewTab } from "@/lib/site-surface";

type NavigationButtonProps = {
  children: React.ReactNode;
  className?: string;
  href: string;
  title?: string;
  style?: React.CSSProperties;
  withArtBoardTransition?: boolean;
};

/**
 * Use this when a control looks like a button but should move the user to
 * another app route. This keeps the UI semantic as a real button instead of
 * styling an anchor to look like one.
 */
export function NavigationButton({
  children,
  className = "",
  href,
  title,
  style,
  withArtBoardTransition = false,
}: NavigationButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [isNavigating, startNavigation] = useTransition();

  if (withArtBoardTransition) {
    return (
      <ArtBoardTransitionButton className={className} href={href} style={style} title={title}>
        {children}
      </ArtBoardTransitionButton>
    );
  }

  function handleClick() {
    if (shouldOpenArtBoardInNewTab(pathname, href)) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }

    if (/^(https?:|mailto:|tel:)/.test(href)) {
      if (href.startsWith("mailto:") || href.startsWith("tel:")) {
        window.location.href = href;
        return;
      }

      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }

    if (href.startsWith("#")) {
      document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    startNavigation(() => router.push(href));
  }

  return (
    <><UiLoadingOverlay active={isNavigating} label="Učitavamo stranicu" />
    <button className={className} style={style} onClick={handleClick} title={title} type="button">
      {children}
    </button></>
  );
}
