"use client";
import { useState } from "react";
import { createProfileMemoryAdapter, type ProfileEditorSeed } from "@/lib/portfolio-profile-memory";
import { PortfolioBuilderEditorShell } from "./portfolio-builder-editor-shell";
import { pendingPortfolioReturn } from "@/lib/portfolio-preview-session";
import type { ProfileMemoryAdapter } from "@/lib/portfolio-profile-memory";
export function PortfolioProfileEditor({ seed, initialTheme = "light" }: { seed: ProfileEditorSeed; initialTheme?: "light" | "dark" }) {
  const [adapter] = useState(() => { const pending = pendingPortfolioReturn("profile-memory"); return pending && pending.project.artistAccountId === seed.project.artistAccountId ? pending.adapter as ProfileMemoryAdapter : createProfileMemoryAdapter(seed); });
  return <PortfolioBuilderEditorShell project={adapter.getSnapshot()} adapter={adapter} initialTheme={initialTheme} />;
}
