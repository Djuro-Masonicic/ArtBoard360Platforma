import { notFound, redirect } from "next/navigation";

// Keep old delivery links usable through the shared checkout and download page.
// Access still requires the purchase's HttpOnly delivery cookie.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  redirect(`/pretplata/placanje?proizvod=portfolio&narudzbina=${id}`);
}
