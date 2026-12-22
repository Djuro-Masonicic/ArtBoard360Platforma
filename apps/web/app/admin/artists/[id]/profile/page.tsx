import { requireAdminSession } from '@/lib/admin-session';
import { getArtistInspection } from '@/services/artist-inspection';
import { ArtistProfileContent } from '@/components/artist-profile-content';
import { ArtistInspectionBanner } from '@/components/artist-inspection-banner';
export const dynamic = 'force-dynamic';
export const metadata = {title:'Administratorski pregled profila',robots:{index:false,follow:false}};
export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{collection?:string}>}) {
  const {token}=await requireAdminSession(); const {id}=await params;
  const {artist}=await getArtistInspection(token,id,'profile');
  return <><ArtistInspectionBanner name={artist.name}/><div data-public-font-rendering="" data-ab-public-type="" className="mx-auto w-full max-w-[100vw] px-5 py-8 sm:px-8 sm:py-10 lg:px-10 lg:py-12"><ArtistProfileContent artist={artist} selectedCollectionId={(await searchParams).collection} inspectionBasePath={`/admin/artists/${id}/profile`}/></div></>;
}
