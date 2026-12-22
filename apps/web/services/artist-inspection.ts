import { notFound } from 'next/navigation';
import { apiFetch, ApiError } from './api';
import type { ArtistInspection } from '@/lib/artist-inspection';
export async function getArtistInspection(token:string,id:string,view:'dashboard'|'profile',page=1) {
  try {
    return await apiFetch<ArtistInspection>(`/admin/artists/${encodeURIComponent(id)}/inspection/${view}?page=${page}`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'});
  } catch(error) {
    // The API has already recorded this denial. Do not expose private profile
    // existence, or turn an ordinary permission denial into a server error.
    if(error instanceof ApiError && [400,401,403,404].includes(error.status))notFound();
    throw error;
  }
}
