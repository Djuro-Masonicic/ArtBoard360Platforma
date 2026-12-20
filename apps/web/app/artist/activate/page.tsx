import { AuthPageShell } from '@/components/auth-page-shell';
import { ArtistActivation } from '@/components/artist-activation';
export const dynamic='force-dynamic';
export default function ActivatePage(){return <AuthPageShell title="Aktiviraj ArtBoard nalog" description="Izaberi svoju lozinku. Aktivacioni link je jednokratan i važi 24 sata."><ArtistActivation/></AuthPageShell>}
