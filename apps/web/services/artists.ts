import type { Artist, PaginatedResponse } from "@/types/api";

import { apiFetch, buildQueryString } from "./api";

export function getArtists(query?: Record<string, string | number | boolean | undefined>) {
  return apiFetch<PaginatedResponse<Artist>>(`/artists${buildQueryString(query)}`);
}

export function getAdminArtists(token: string, query?: Record<string, string | number | boolean | undefined>) {
  return apiFetch<PaginatedResponse<Artist>>(`/admin/artists${buildQueryString(query)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function getArtistBySlug(slug: string) {
  return apiFetch<Artist>(`/artists/${slug}`);
}
