import { redirect } from 'next/navigation';
import { getArtistSessionUser } from '@/lib/artist-session';
import { AuthPageShell } from '@/components/auth-page-shell';
import { LegacyPasswordChange } from '@/components/legacy-password-change';
export const dynamic='force-dynamic';
export default async function Page(){const session=await getArtistSessionUser();if(!session)redirect('/artist/login');return <AuthPageShell title="Postavi novu lozinku" description="Prije nastavka promijeni privremenu lozinku. Nova lozinka treba da ima najmanje osam znakova, slovo i broj."><LegacyPasswordChange/></AuthPageShell>}
