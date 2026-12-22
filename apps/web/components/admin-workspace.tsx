"use client";
import { useEffect } from "react";
import { privateFiles } from "@/lib/private-file-loader";
import Link from "@/components/ui-link";
import { usePathname } from "next/navigation";
import { Activity, BriefcaseBusiness, FileText, LayoutDashboard, Mail, Megaphone, Settings, ShieldCheck, Trash2, Users } from "lucide-react";
import { logoutAdminAction } from "@/actions/admin-auth";
import { ArtBoardHeaderLogo } from "@/components/artboard-header-logo";
import styles from "./admin-workspace.module.css";

const links = [
  { href: "/admin/application-logs", label: "Aplikativne greške", helper: "Dijagnostika i evidencija", icon: Activity },
  { href: "/admin/analytics/users", label: "Analitika korisnika", helper: "Aktivnost i novi nalozi", icon: Users },
  { href: "/admin/analytics/features", label: "Analitika funkcionalnosti", helper: "Operacije i ishodi", icon: Activity },
  { href: "/admin/analytics/visitors", label: "Posjete i pregledi", helper: "Dobrovoljna analitika", icon: Activity },
  { href: "/admin", label: "Pregled", helper: "Sažetak platforme", icon: LayoutDashboard },
  { href: "/admin/admissions", label: "Prijave", helper: "Pregled i odobravanje", icon: FileText },
  { href: "/admin/artists", label: "Umjetnici", helper: "Profili i sadržaj", icon: Users },
  { href: "/admin/portfolios", label: "Portfoliji", helper: "PDF projekti i plaćanja", icon: BriefcaseBusiness },
  { href: "/admin/opportunities", label: "Oglasi", helper: "Konkursi i prilike", icon: Megaphone },
  { href: "/admin/portfolio-purchases", label: "Kupovine", helper: "Jednokratne naplate", icon: BriefcaseBusiness },
  { href: "/admin/artist-deletion-requests", label: "Brisanje naloga", helper: "Zahtjevi umjetnika", icon: Trash2 },
  { href: "/admin/messages", label: "Poruke", helper: "Inbox u pripremi", icon: Mail },
  { href: "/admin/settings", label: "Podešavanja", helper: "Sistemske opcije", icon: Settings },
];

export function AdminWorkspace({ children, name = "Administrator", email }: { children: React.ReactNode; name?: string; email?: string }) {
  useEffect(() => () => privateFiles.clear(), []);
  const pathname = usePathname();
  if (/^\/admin\/artists\/[^/]+\/(view|profile)$/.test(pathname)) return <>{children}</>;
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "A";
  return <div className={styles.workspace} data-admin-workspace="">
    <header className={styles.header}>
      <Link href="/admin" className={styles.brand} aria-label="ArtBoard administracija"><ArtBoardHeaderLogo reactive={false} tone="dark"/><span>Administracija</span></Link>
      <div className={styles.account}><span>{name}</span><form action={logoutAdminAction} onSubmit={() => privateFiles.clear()}><button type="submit">Odjavi se</button></form></div>
    </header>
    <div className={styles.layout}>
      <aside className={styles.sidebar} data-admin-sidebar="">
        <div className={styles.profile}>
          <span className={styles.eyebrow}><i aria-hidden="true"/>Admin profil</span>
          <div className={styles.identity}><span className={styles.avatar} aria-hidden="true">{initials}</span><div><span className={styles.badge}><ShieldCheck size={13} aria-hidden="true"/>Administrator</span><h2>{name}</h2>{email?<p>{email}</p>:null}</div></div>
        </div>
        <nav className={styles.navigation} aria-label="Admin sekcije">{links.map(({href,label,helper,icon:Icon})=>{
          const active = href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
          return <Link key={href} href={href} aria-current={active?"page":undefined}><span className={styles.icon}><Icon size={19} strokeWidth={1.8} aria-hidden="true"/></span><span><strong>{label}</strong><small>{helper}</small></span></Link>;
        })}</nav>
      </aside>
      <main className={styles.content}>{children}</main>
    </div>
  </div>;
}
