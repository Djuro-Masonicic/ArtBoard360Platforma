"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { logoutAdminAction } from "@/actions/admin-auth";
import { logoutArtistAction } from "@/app/artist/login/actions";
import { UiLoader } from "./ui-loader";
import { privateFiles } from "@/lib/private-file-loader";

export function AccountLogoutForm({ kind = "artist", className, buttonClassName, children, disabled = false }: {
  kind?: "artist" | "admin";
  className?: string;
  buttonClassName?: string;
  children: ReactNode;
  disabled?: boolean;
}) {
  return <form action={kind === "admin" ? logoutAdminAction : logoutArtistAction} className={className} onSubmit={() => privateFiles.clear()}>
    <LogoutButton className={buttonClassName} disabled={disabled}>{children}</LogoutButton>
  </form>;
}

function LogoutButton({ className, children, disabled }: { className?: string; children: ReactNode; disabled: boolean }) {
  const { pending } = useFormStatus();
  return <button className={className} type="submit" aria-label="Odjavi se" disabled={disabled || pending}>
    {pending ? <UiLoader variant="inline" label="Odjavljivanje…" /> : children}
  </button>;
}
