"use client";

import { useEffect, useState } from "react";

import { createGuestPortfolioMemoryAdapter, type GuestPortfolioMemoryAdapter } from "@/lib/guest-portfolio-memory";
import { PortfolioBuilderEditorShell } from "./portfolio-builder-editor-shell";
import { UiLoadingOverlay } from "./ui-loading-overlay";
import { pendingPortfolioReturn } from "@/lib/portfolio-preview-session";

export function GuestPortfolioBuilderForm({ initialTheme = "light" }: { initialTheme?: "light" | "dark" }) {
  const [adapter, setAdapter] = useState<GuestPortfolioMemoryAdapter | null>(null);

  useEffect(() => {
    setAdapter(current => current ?? pendingPortfolioReturn("guest-memory")?.adapter as GuestPortfolioMemoryAdapter ?? createGuestPortfolioMemoryAdapter());
  }, []);

  if (!adapter) return <UiLoadingOverlay active label="Otvaramo Portfolio Builder" detail="Pripremamo privremeni editor za tvoj portfolio." />;
  return <PortfolioBuilderEditorShell project={adapter.getSnapshot()} adapter={adapter} initialTheme={initialTheme} />;
}
