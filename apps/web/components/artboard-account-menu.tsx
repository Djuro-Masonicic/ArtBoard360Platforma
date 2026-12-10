"use client";

import { ArrowUpRight, BriefcaseBusiness, Camera, ChevronRight, FileText, LayoutDashboard, LogOut, QrCode, UserRound } from "lucide-react";
import Link from "@/components/ui-link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { AccountLogoutForm } from "./account-logout-form";
import styles from "./artboard-account-menu.module.css";

type AccountSession = {
  kind?: "artist" | "admin";
  name: string;
  avatarUrl?: string | null;
  primaryHref: string;
  publicProfileHref?: string;
};

const tools = [
  { href: "/generator", label: "Generator promotivnih materijala", icon: Camera, tone: "#1677ff" },
  { href: "/portfolio-builder", label: "Portfolio Builder", icon: FileText, tone: "#ef3154" },
  { href: "/qr-vizit-karta", label: "QR vizit karta", icon: QrCode, tone: "#a47000" },
  { href: "/oglasi", label: "Oglasna tabla", icon: BriefcaseBusiness, tone: "#7451d8" },
];

export function ArtBoardAccountMenu({ session, onOpen, closeWhen = false }: {
  session: AccountSession; onOpen?: () => void; closeWhen?: boolean;
}) {
  const pathname = usePathname();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const hoverOpened = useRef(false);
  const [open, setOpen] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState<string | null>(null);
  const [position, setPosition] = useState({ left: 12, top: 70, anchor: 24 });
  const close = useCallback(() => { setOpen(false); hoverOpened.current = false; }, []);
  const initials = session.name.trim().split(/\s+/u).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "A";

  useEffect(() => close(), [pathname, close]);
  useEffect(() => { if (closeWhen) close(); }, [closeWhen, close]);
  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      if (!trigger.current || !popover.current) return;
      const rect = trigger.current.getBoundingClientRect();
      const width = popover.current.getBoundingClientRect().width;
      const center = rect.left + rect.width / 2;
      const left = Math.max(12, Math.min(center - width / 2, document.documentElement.clientWidth - width - 12));
      const next = { left, top: rect.bottom, anchor: center - left };
      setPosition(previous => previous.left === next.left && previous.top === next.top && previous.anchor === next.anchor ? previous : next);
    }
    place();
    const observer = new ResizeObserver(place);
    if (trigger.current) observer.observe(trigger.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { observer.disconnect(); window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") { close(); trigger.current?.focus(); }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open, close]);

  function show() { setOpen(true); onOpen?.(); }

  return <div ref={root} className={styles.account}
    onPointerEnter={event => {
      if (event.pointerType === "mouse" && window.matchMedia("(hover: hover)").matches && !open) {
        hoverOpened.current = true;
        show();
      }
    }}
    onPointerLeave={event => { if (event.pointerType === "mouse" && !root.current?.contains(document.activeElement)) close(); }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}>
    <button ref={trigger} className={styles.trigger} type="button" aria-label="Otvori korisnički meni" aria-expanded={open} aria-controls={id}
      onClick={() => { if (hoverOpened.current) hoverOpened.current = false; else if (open) close(); else show(); }}
      onKeyDown={event => {
        if (event.key === "ArrowDown") {
          event.preventDefault(); show();
          requestAnimationFrame(() => root.current?.querySelector<HTMLAnchorElement>("nav a")?.focus());
        }
      }}>
      {session.avatarUrl && failedAvatar !== session.avatarUrl
        ? <img src={session.avatarUrl} alt={`Profilna fotografija: ${session.name}`} onError={() => setFailedAvatar(session.avatarUrl ?? null)} />
        : <span aria-hidden="true">{initials}</span>}
    </button>
    <div ref={popover} className={styles.popover} hidden={!open} style={{ left: position.left, top: position.top, "--menu-anchor": `${position.anchor}px`, "--menu-top": `${position.top}px` } as CSSProperties}>
      <nav className={styles.panel} id={id} aria-label="Korisnički meni">
        <div className={styles.identity}>
          <span className={styles.profileAvatar} aria-hidden="true">{session.avatarUrl && failedAvatar !== session.avatarUrl ? <img src={session.avatarUrl} alt="" onError={() => setFailedAvatar(session.avatarUrl ?? null)} /> : initials}</span>
          <span className={styles.identityCopy}><span>{session.kind === "admin" ? "ADMIN NALOG" : "MOJ NALOG"}</span><strong>{session.name}</strong></span>
        </div>
        <Link className={`${styles.item} ${styles.dashboard}`} href={session.primaryHref} onClick={close} aria-label={session.kind === "admin" ? "Admin panel" : "Dashboard"}>
          <span className={styles.dashboardIcon}><LayoutDashboard aria-hidden="true" size={20} /></span>
          <span className={styles.dashboardCopy}><strong>{session.kind === "admin" ? "Admin panel" : "Dashboard"}</strong><span>{session.kind === "admin" ? "Upravljanje platformom" : "Profil, radovi i podešavanja"}</span></span>
          <ArrowUpRight className={styles.linkArrow} aria-hidden="true" size={18} />
        </Link>
        {session.kind !== "admin" ? <>
          {session.publicProfileHref ? <Link className={`${styles.item} ${styles.publicProfile}`} href={session.publicProfileHref} onClick={close}><UserRound aria-hidden="true" size={18} /><span>Javni profil</span><ArrowUpRight className={styles.linkArrow} aria-hidden="true" size={16} /></Link> : null}
          <div className={styles.group}><span>TVOJI ALATI</span><span className={styles.groupLine} /></div>
          <div className={styles.tools}>
            {tools.map(({ href, label, icon: Icon, tone }) => <Link className={styles.tool} href={href} key={href} onClick={close} aria-label={label} style={{ "--tool-tone": tone } as CSSProperties}>
              <span className={styles.toolTop}><span className={styles.toolIcon}><Icon aria-hidden="true" size={19} /></span><ArrowUpRight className={styles.toolArrow} aria-hidden="true" size={15} /></span>
              <span>{label}</span>
            </Link>)}
          </div>
        </> : null}
        <AccountLogoutForm kind={session.kind} className={styles.logoutForm} buttonClassName={`${styles.item} ${styles.logout}`}><LogOut aria-hidden="true" size={18} /><span>Odjavi se</span><ChevronRight className={styles.linkArrow} aria-hidden="true" size={16} /></AccountLogoutForm>
      </nav>
    </div>
  </div>;
}
