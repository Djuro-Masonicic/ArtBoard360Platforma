import { requireAdminSession } from "@/lib/admin-session";
import { AdminWorkspace } from "@/components/admin-workspace";

/**
 * Every admin page passes through one shared auth gate so the editorial area
 * does not rely on each route remembering to protect itself manually.
 */
export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user } = await requireAdminSession();
  return <AdminWorkspace name={user.name} email={user.email}>{children}</AdminWorkspace>;
}
