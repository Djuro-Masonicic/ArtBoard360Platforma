import { notFound, redirect } from "next/navigation";
import { AdminAdmissionEditor } from "@/components/admin-admission-editor";
import { getAdminSessionToken } from "@/lib/admin-session";
import { getArtistSubmissionById } from "@/services/artist-submissions";
import { ARTBOARD_DISCIPLINES } from "@/lib/artboard-disciplines";
import { ApiError } from "@/services/api";

export default async function AdmissionDetailPage({ params }: {params:Promise<{id:string}>}) {
  const token=await getAdminSessionToken();if(!token)redirect("/login");
  const {id}=await params;
  try {
    const submission=await getArtistSubmissionById(id,token);
    return <AdminAdmissionEditor submission={submission} disciplines={ARTBOARD_DISCIPLINES.map(d=>({...d,id:d.slug}))}/>;
  }catch(error){if(error instanceof ApiError&&error.status===404)notFound();throw error;}
}
