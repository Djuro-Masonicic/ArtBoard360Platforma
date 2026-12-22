import { requireAdminSession } from '@/lib/admin-session';
import { getArtistInspection } from '@/services/artist-inspection';
import { ArtistInspectionDashboard } from '@/components/artist-inspection-dashboard';
export const dynamic = 'force-dynamic';
export const metadata = {title:'Administratorski pregled naloga',robots:{index:false,follow:false}};
export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{page?:string}>}) {
  const {token}=await requireAdminSession(); const {id}=await params; const q=await searchParams;
  const page=/^[1-9]\d{0,5}$/.test(q.page??'')?Number(q.page):1;
  const data=await getArtistInspection(token,id,'dashboard',page);
  return <ArtistInspectionDashboard data={data}/>;
}
