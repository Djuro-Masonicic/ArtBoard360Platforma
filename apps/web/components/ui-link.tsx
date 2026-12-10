"use client";

import NextLink, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

import { UiLoadingOverlay } from "./ui-loading-overlay";

/** Keep Next navigation semantics; show feedback only while Next reports a pending navigation. */
export default function UiLink({ children, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink {...props}>{children}<NavigationFeedback /></NextLink>;
}

function NavigationFeedback() {
  const { pending } = useLinkStatus();
  return <UiLoadingOverlay active={pending} label="Učitavamo stranicu" detail="Sadržaj će se prikazati čim bude spreman." />;
}
