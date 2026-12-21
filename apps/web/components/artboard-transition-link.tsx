"use client";

import { usePathname, useRouter } from "next/navigation";
import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  MouseEvent,
  ReactNode,
} from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArtBoardIntroOverlay } from "./artboard-intro-overlay";
import { UiLoadingScreen } from "./ui-loading-scene";

import { shouldOpenArtBoardInNewTab } from "@/lib/site-surface";

export const ARTBOARD_TRANSITION_DURATION_MS = 5750;
export const ARTBOARD_TRANSITION_SESSION_KEY = "artboard-transition-started-at";
export const ARTBOARD_INTRO_SEEN_SESSION_KEY = "artboard-intro-seen-v2";

const RECENT_ARTBOARD_TRANSITION_WINDOW_MS = 8000;

const ARTBOARD_PATH_PREFIXES = [
  "/artboard",
  "/admin",
  "/umjetnici",
  "/umjetnik",
  "/artists",
  "/artist",
  "/login",
  "/oglasi",
  "/paketi",
  "/prijava",
  "/prijava-umjetnika",
  "/registracija",
  "/nalog",
  "/pretplata",
  "/portfolio-builder",
];

type TransitionControlProps = {
  children: ReactNode;
  className?: string;
  href: string;
};

type ArtBoardTransitionButtonProps = TransitionControlProps &
  ButtonHTMLAttributes<HTMLButtonElement>;

type ArtBoardTransitionLinkProps = TransitionControlProps &
  AnchorHTMLAttributes<HTMLAnchorElement>;

function isExternalHref(href: string) {
  return /^(https?:|mailto:|tel:)/.test(href);
}

function shouldUseNativeLink(event: MouseEvent<HTMLAnchorElement>) {
  return (
    event.button !== 0 ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    event.currentTarget.target === "_blank"
  );
}

function useArtBoardTransition(href: string) {
  const router = useRouter();
  const pathname = usePathname();
  const opensArtBoardInNewTab = shouldOpenArtBoardInNewTab(pathname, href);
  const [isAnimating, setIsAnimating] = useState(false);

  const navigate = useCallback(() => {
    if (opensArtBoardInNewTab) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }

    if (href.startsWith("#")) {
      document.querySelector(href)?.scrollIntoView({ behavior: "smooth" });
      setIsAnimating(false);
      return;
    }

    if (isExternalHref(href)) {
      window.location.assign(href);
      return;
    }

    router.push(href);
  }, [href, opensArtBoardInNewTab, router]);

  useEffect(() => {
    if (!isAnimating) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      rememberTransitionForHref(href);
      navigate();
    }, getArtBoardIntroDurationMs());

    return () => window.clearTimeout(timeoutId);
  }, [href, isAnimating, navigate]);

  return {
    isAnimating,
    opensArtBoardInNewTab,
    startTransition: () => {
      if (opensArtBoardInNewTab) {
        navigate();
        return;
      }

      if (!shouldAnimateArtBoardTransition(pathname, href)) {
        navigate();
        return;
      }

      markArtBoardIntroAsSeen();
      setIsAnimating(true);
    },
  };
}

/**
 * Button version of the ArtBoard transition. Use this when the visual control
 * is a button, but we still want to move the user to the ArtBoard route after
 * the loading animation finishes.
 */
export function ArtBoardTransitionButton({
  children,
  className = "",
  href,
  onClick,
  type = "button",
  ...props
}: ArtBoardTransitionButtonProps) {
  const { isAnimating, startTransition } = useArtBoardTransition(href);

  return (
    <>
      <button
        {...props}
        className={className}
        disabled={props.disabled || isAnimating}
        onClick={(event) => {
          onClick?.(event);

          if (event.defaultPrevented || isAnimating) {
            return;
          }

          startTransition();
        }}
        type={type}
      >
        {children}
      </button>

      {isAnimating ? <ArtBoardIntroOverlay /> : null}
    </>
  );
}

/**
 * Anchor version for places where the markup should stay a real link, such as
 * the public header. Normal browser shortcuts still work: ctrl/cmd-click opens
 * the link without hijacking it with the transition.
 */
export function ArtBoardTransitionLink({
  children,
  className = "",
  href,
  onClick,
  ...props
}: ArtBoardTransitionLinkProps) {
  const { isAnimating, opensArtBoardInNewTab, startTransition } =
    useArtBoardTransition(href);

  return (
    <>
      <a
        {...props}
        className={className}
        href={href}
        rel={opensArtBoardInNewTab ? "noopener noreferrer" : props.rel}
        target={opensArtBoardInNewTab ? "_blank" : props.target}
        onClick={(event) => {
          onClick?.(event);

          if (event.defaultPrevented || shouldUseNativeLink(event) || isAnimating) {
            return;
          }

          event.preventDefault();
          startTransition();
        }}
      >
        {children}
      </a>

      {isAnimating ? <ArtBoardIntroOverlay /> : null}
    </>
  );
}

export function getArtBoardIntroDurationMs() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1050 : ARTBOARD_TRANSITION_DURATION_MS;
}

export function ArtBoardDirectEntry() {
  const [entryState, setEntryState] = useState<"checking" | "animating" | "hidden">("checking");
  const shouldPlayRef = useRef<boolean | null>(null);

  useEffect(() => {
    // Keep the same decision during React's development effect replay.
    if (shouldPlayRef.current === null) {
      let transitionStartedAt = 0;
      try {
        transitionStartedAt = Number(window.sessionStorage.getItem(ARTBOARD_TRANSITION_SESSION_KEY));
      } catch {
        // The intro also works when browser storage is unavailable.
      }
      const followedAnimatedTransition = Number.isFinite(transitionStartedAt) && Date.now() - transitionStartedAt < RECENT_ARTBOARD_TRANSITION_WINDOW_MS;
      shouldPlayRef.current = !followedAnimatedTransition && !hasSeenArtBoardIntro();
      if (shouldPlayRef.current) markArtBoardIntroAsSeen();
    }

    if (!shouldPlayRef.current) {
      setEntryState("hidden");
      return;
    }

    setEntryState("animating");
    const timeoutId = window.setTimeout(() => setEntryState("hidden"), getArtBoardIntroDurationMs());
    return () => window.clearTimeout(timeoutId);
  }, []);

  if (entryState === "checking") return <UiLoadingScreen label="Pripremamo ArtBoard" />;
  return entryState === "animating" ? <ArtBoardIntroOverlay /> : null;
}

function shouldAnimateArtBoardTransition(currentPathname: string, href: string) {
  const targetPathname = getHrefPathname(href);

  if (!targetPathname || !isArtBoardPath(targetPathname)) {
    return false;
  }

  return !isArtBoardPath(currentPathname) && !hasSeenArtBoardIntro();
}

export function hasSeenArtBoardIntro() {
  try {
    return window.sessionStorage.getItem(ARTBOARD_INTRO_SEEN_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

function markArtBoardIntroAsSeen() {
  try {
    window.sessionStorage.setItem(ARTBOARD_INTRO_SEEN_SESSION_KEY, "1");
  } catch {
    // Storage can be unavailable in strict privacy modes; the intro still works normally.
  }
}

function rememberTransitionForHref(href: string) {
  const targetPathname = getHrefPathname(href);

  if (!targetPathname || !isArtBoardPath(targetPathname)) {
    return;
  }

  try {
    window.sessionStorage.setItem(ARTBOARD_TRANSITION_SESSION_KEY, String(Date.now()));
  } catch {
    // Storage failure must not prevent navigation.
  }
}

function getHrefPathname(href: string) {
  if (href.startsWith("#")) {
    return null;
  }

  if (isExternalHref(href)) {
    try {
      const url = new URL(href);

      if (url.origin !== window.location.origin) {
        return null;
      }

      return url.pathname;
    } catch {
      return null;
    }
  }

  return href.split(/[?#]/)[0] || "/";
}

function isArtBoardPath(pathname: string) {
  return ARTBOARD_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
