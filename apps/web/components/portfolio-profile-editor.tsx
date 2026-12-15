"use client";
import { useState } from "react";
import { createProfileMemoryAdapter, type ProfileEditorSeed } from "@/lib/portfolio-profile-memory";
import { PortfolioBuilderEditorShell } from "./portfolio-builder-editor-shell";
export function PortfolioProfileEditor({ seed, initialTheme = "light" }: { seed: ProfileEditorSeed; initialTheme?: "light" | "dark" }) {
  const [adapter] = useState(() => createProfileMemoryAdapter(seed));
  return <PortfolioBuilderEditorShell project={adapter.getSnapshot()} adapter={adapter} initialTheme={initialTheme} />;
}
