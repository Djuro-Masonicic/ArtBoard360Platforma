import type {
  ArtistSubmissionListItem,
  ArtistSubmissionResponse,
  ArtistSubmissionStatus,
  PaginatedResponse,
} from "@/types/api";

import { ApiError, apiFetch, buildQueryString } from "./api";

function buildAdminHeaders(authToken?: string) {
  if (!authToken) {
    return undefined;
  }

  return {
    Authorization: `Bearer ${authToken}`,
  };
}

export interface SubmitArtistSubmissionPayload {
  fullName: string;
  email: string;
  phone?: string;
  city: string;
  biography: string;
  artistStatement?: string;
  motto?: string;
  mottoAuthor?: string;
  showEmailPublic: boolean;
  presentationForms: string[];
  blogUrl?: string;
  notes?: string;
  confirmedRules: boolean;
  containsNsfw: boolean;
  disciplines: string[];
  portfolioLinks: string[];
  socialLinks: string[];
  portfolioPdf?: File | null;
  profilePhoto: File;
  coverPhoto: File;
  featuredWorks: File[];
}

/**
 * The frontend sends one multipart request so the backend can validate the
 * entire submission, upload files to R2, store metadata, and send email.
 */
export function submitArtistSubmission(payload: SubmitArtistSubmissionPayload) {
  const formData = new FormData();
  formData.set("fullName", payload.fullName);
  formData.set("email", payload.email);
  formData.set("city", payload.city);
  formData.set("biography", payload.biography);
  formData.set("showEmailPublic", String(payload.showEmailPublic));
  formData.set("presentationForms", JSON.stringify(payload.presentationForms));
  formData.set("confirmedRules", String(payload.confirmedRules));
  formData.set("containsNsfw", String(payload.containsNsfw));
  formData.set("disciplines", JSON.stringify(payload.disciplines));
  formData.set("portfolioLinks", JSON.stringify(payload.portfolioLinks));
  formData.set("socialLinks", JSON.stringify(payload.socialLinks));
  formData.set("profilePhoto", payload.profilePhoto);
  formData.set("coverPhoto", payload.coverPhoto);

  if (payload.phone) {
    formData.set("phone", payload.phone);
  }

  if (payload.motto) {
    formData.set("motto", payload.motto);
  }

  if (payload.artistStatement) {
    formData.set("artistStatement", payload.artistStatement);
  }

  if (payload.mottoAuthor) {
    formData.set("mottoAuthor", payload.mottoAuthor);
  }

  if (payload.blogUrl) {
    formData.set("blogUrl", payload.blogUrl);
  }

  if (payload.notes) {
    formData.set("notes", payload.notes);
  }

  if (payload.portfolioPdf) {
    formData.set("portfolioPdf", payload.portfolioPdf);
  }

  for (const artwork of payload.featuredWorks) {
    formData.append("featuredWorks", artwork);
  }

  return apiFetch<ArtistSubmissionResponse>(
    "/artist-submissions",
    {
      method: "POST",
      body: formData,
    },
    "browser",
  );
}

export function getArtistSubmissions(query?: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: ArtistSubmissionStatus | "";
}, authToken?: string) {
  return apiFetch<PaginatedResponse<ArtistSubmissionListItem>>(
    `/artist-submissions${buildQueryString(query)}`,
    {
      headers: buildAdminHeaders(authToken),
    },
  );
}

export function getArtistSubmissionById(id: string, authToken?: string) {
  return apiFetch<ArtistSubmissionListItem>(`/artist-submissions/${id}`, {
    headers: buildAdminHeaders(authToken),
  });
}

export function updateArtistSubmission(
  id: string,
  payload: {
    expectedUpdatedAt?: string;
    fullName: string;
    email: string;
    phone?: string;
    city?: string;
    biography: string;
    artistStatement?: string;
    motto?: string;
    mottoAuthor?: string;
    showEmailPublic?: boolean;
    presentationForms?: string[];
    blogUrl?: string;
    notes?: string;
    adminNotes?: string;
    confirmedRules: boolean;
    containsNsfw?: boolean;
    status: ArtistSubmissionStatus;
    disciplines: string[];
    portfolioLinks: string[];
    socialLinks: string[];
    keptArtworkIds?: string[];
  },
) {
  return fetchAdminSubmissionUpdate(id, payload);
}

async function fetchAdminSubmissionUpdate(
  id: string,
  payload: {
    expectedUpdatedAt?: string;
    fullName: string;
    email: string;
    phone?: string;
    city?: string;
    biography: string;
    artistStatement?: string;
    motto?: string;
    mottoAuthor?: string;
    showEmailPublic?: boolean;
    presentationForms?: string[];
    blogUrl?: string;
    notes?: string;
    adminNotes?: string;
    confirmedRules: boolean;
    containsNsfw?: boolean;
    status: ArtistSubmissionStatus;
    disciplines: string[];
    portfolioLinks: string[];
    socialLinks: string[];
    keptArtworkIds?: string[];
  },
) {
  const response = await fetch(`/api/admin/submissions/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  if (!response.ok) {
    let responsePayload: unknown = undefined;

    try {
      responsePayload = await response.json();
    } catch {
      responsePayload = undefined;
    }

    const message =
      typeof responsePayload === "object" && responsePayload !== null && "message" in responsePayload
        ? String((responsePayload as { message: string }).message)
        : `Request failed with status ${response.status}`;

    throw new ApiError(message, response.status, responsePayload);
  }

  return response.json() as Promise<ArtistSubmissionListItem>;
}

export async function requestArtistSubmissionRevision(id: string, payload: { message: string; artworkIds: string[] }) {
  const response = await fetch(`/api/admin/submissions/${id}/request-revision`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new ApiError(data.message ?? "Zahtjev nije poslat.", response.status, data);
  return data as { submission: ArtistSubmissionListItem; emailSent: boolean; message: string };
}

export interface SubmissionRevisionContext {
  name: string; message: string; expiresAt: string;
  artworks: Array<{ id: string; imageUrl: string; originalFileName: string; orderIndex: number; flagged: boolean }>;
}
export function getSubmissionRevision(token: string) {
  return apiFetch<SubmissionRevisionContext>("/artist-submissions/revisions/context", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }), cache: "no-store" }, "browser");
}
export function resubmitArtistSubmission(token: string, removed: string[], files: File[], reply: string) {
  const form = new FormData();form.set("token", token);form.set("removeArtworkIds", JSON.stringify(removed));form.set("reply", reply);
  for (const file of files) form.append("featuredWorks", file);
  return apiFetch<{ success: boolean; message: string }>("/artist-submissions/revisions/resubmit", { method: "POST", headers: { "X-Submission-Revision-Token": token }, body: form }, "browser");
}
