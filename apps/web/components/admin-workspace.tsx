"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logoutAdminAction } from "@/actions/admin-auth";
import { ArtBoardHeaderLogo } from "@/components/artboard-header-logo";
import styles from "./admin-workspace.module.css";

export function AdminWorkspace({ children, name }: { children: React.ReactNode; name?: string }) {
  const pathname = usePathname();
  const links = [{href:"/admin",label:"Pregled"},{href:"/admin/admissions",label:"Prijave umjetnika"},{href:"/admin/opportunities",label:"Oglasi"}];
  return <div className={styles.workspace}>
    <header className={styles.header}>
      <Link href="/admin" className={styles.brand} aria-label="ArtBoard administracija"><ArtBoardHeaderLogo reactive={false} tone="dark"/><span>Administracija</span></Link>
      <nav aria-label="Administracija">{links.map(link=><Link key={link.href} href={link.href} aria-current={(link.href==="/admin"?pathname===link.href:pathname.startsWith(link.href))?"page":undefined}>{link.label}</Link>)}</nav>
      <div className={styles.account}><span>{name??"Administrator"}</span><Link href="/artboard">Javni sajt ↗</Link><form action={logoutAdminAction}><button type="submit">Odjavi se</button></form></div>
    </header>
    <main className={styles.content}>{children}</main>
  </div>;
}
