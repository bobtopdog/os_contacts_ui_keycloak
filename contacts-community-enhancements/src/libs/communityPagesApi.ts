import type {
  CommunityCardData, CommunityDetail, CommunityPoc,
  CommunityNote, CommunityHeadline, CommunityMeeting,
  CommunityJoinRequest, CommunityDocument, CommunityLink,
} from '@/types/communityPages';

const NOTES_API = process.env.NEXT_PUBLIC_NOTES_API_URL ?? 'http://localhost:3000';
const json = { 'Content-Type': 'application/json' };

async function ok<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message ?? `${fallback}: ${res.status}`);
  }
  return (await res.json()).data;
}

// ---- Listing + detail ----
export async function getAllCommunities(username: string): Promise<CommunityCardData[]> {
  const res = await fetch(`${NOTES_API}/api/communities/all?username=${encodeURIComponent(username)}`, { cache: 'no-store' });
  return ok(res, 'Failed to load communities');
}

export async function getCommunityDetail(communityId: string, username: string): Promise<CommunityDetail> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/detail?username=${encodeURIComponent(username)}`, { cache: 'no-store' });
  return ok(res, 'Failed to load community');
}

// ---- PoC ----
export async function getCommunityPocs(communityId: string): Promise<CommunityPoc[]> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/poc`, { cache: 'no-store' });
  return ok(res, 'Failed to load PoCs');
}
export async function setCommunityPoc(communityId: string, username: string, isPoc: boolean): Promise<void> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/poc`, {
    method: isPoc ? 'POST' : 'DELETE', headers: json, body: JSON.stringify({ username }),
  });
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message ?? `Failed: ${res.status}`); }
}

// ---- Private note ----
export async function getMyCommunityNote(communityId: string, username: string): Promise<CommunityNote | null> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/notes?username=${encodeURIComponent(username)}`, { cache: 'no-store' });
  return ok(res, 'Failed to load note');
}
export async function postCommunityNote(communityId: string, username: string, comment: string): Promise<CommunityNote> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/notes`, { method: 'POST', headers: json, body: JSON.stringify({ username, comment }) });
  return ok(res, 'Failed to save note');
}
export async function patchCommunityNote(noteId: string, username: string, comment: string): Promise<CommunityNote> {
  const res = await fetch(`${NOTES_API}/api/communities/notes/${noteId}`, { method: 'PATCH', headers: json, body: JSON.stringify({ username, comment }) });
  return ok(res, 'Failed to update note');
}
export async function deleteCommunityNote(noteId: string, username: string): Promise<void> {
  const res = await fetch(`${NOTES_API}/api/communities/notes/${noteId}`, { method: 'DELETE', headers: json, body: JSON.stringify({ username }) });
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message ?? `Failed: ${res.status}`); }
}

// ---- Headlines ----
export async function getCommunityHeadlines(communityId: string): Promise<CommunityHeadline[]> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/headlines`, { cache: 'no-store' });
  return ok(res, 'Failed to load headlines');
}
export async function postCommunityHeadline(communityId: string, username: string, title: string, body: string): Promise<CommunityHeadline> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/headlines`, { method: 'POST', headers: json, body: JSON.stringify({ username, title, body }) });
  return ok(res, 'Failed to save headline');
}
export async function patchCommunityHeadline(headlineId: string, username: string, title: string, body: string): Promise<CommunityHeadline> {
  const res = await fetch(`${NOTES_API}/api/communities/headlines/${headlineId}`, { method: 'PATCH', headers: json, body: JSON.stringify({ username, title, body }) });
  return ok(res, 'Failed to update headline');
}
export async function deleteCommunityHeadline(headlineId: string, username: string): Promise<void> {
  const res = await fetch(`${NOTES_API}/api/communities/headlines/${headlineId}`, { method: 'DELETE', headers: json, body: JSON.stringify({ username }) });
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message ?? `Failed: ${res.status}`); }
}

// ---- Meetings (calendar) ----
export async function getCommunityMeetings(communityId: string): Promise<CommunityMeeting[]> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/meetings`, { cache: 'no-store' });
  return ok(res, 'Failed to load meetings');
}

// ---- Tagged contact IDs (existing endpoint) ----
export async function getCommunityContactIds(communityId: string): Promise<string[]> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/contacts`, { cache: 'no-store' });
  return ok(res, 'Failed to load contacts');
}

// ---------------------------------------------------------------------------
// Community enhancements. None of these send a username: the server always
// takes the acting user from the signed-in session.
// ---------------------------------------------------------------------------

async function okVoid(res: Response, fallback: string): Promise<void> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message ?? `${fallback}: ${res.status}`);
  }
}

// ---- Edit + hide (owner) ----
export async function updateCommunity(
  communityId: string,
  payload: { name: string; description: string; classification: string }
): Promise<CommunityDetail> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}`, {
    method: 'PATCH', headers: json, body: JSON.stringify(payload),
  });
  return ok(res, 'Failed to save community');
}

/** Hides the community (nothing is deleted; a database administrator can restore it). */
export async function hideCommunity(communityId: string): Promise<void> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}`, { method: 'DELETE' });
  return okVoid(res, 'Failed to remove community');
}

// ---- Membership requests ----
export async function requestToJoinCommunity(communityId: string): Promise<CommunityJoinRequest> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/join-requests`, { method: 'POST' });
  return ok(res, 'Failed to send request');
}
export async function getCommunityJoinRequests(communityId: string): Promise<CommunityJoinRequest[]> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/join-requests`, { cache: 'no-store' });
  return ok(res, 'Failed to load requests');
}
export async function decideCommunityJoinRequest(requestId: string, approve: boolean): Promise<void> {
  const res = await fetch(`${NOTES_API}/api/communities/join-requests/${requestId}`, {
    method: 'PATCH', headers: json, body: JSON.stringify({ decision: approve ? 'approve' : 'decline' }),
  });
  return okVoid(res, 'Failed to save decision');
}

// ---- Documents ----
export async function getCommunityDocuments(communityId: string): Promise<CommunityDocument[]> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/documents`, { cache: 'no-store' });
  return ok(res, 'Failed to load documents');
}
export async function uploadCommunityDocument(
  communityId: string, file: File, category: string
): Promise<CommunityDocument> {
  const form = new FormData();
  form.append('category', category);
  form.append('file', file);
  // No Content-Type header: the browser sets the multipart boundary itself
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/documents`, { method: 'POST', body: form });
  return ok(res, 'Failed to upload document');
}
export function communityDocumentDownloadUrl(documentId: string): string {
  return `${NOTES_API}/api/communities/documents/${documentId}`;
}
export async function deleteCommunityDocument(documentId: string): Promise<void> {
  const res = await fetch(`${NOTES_API}/api/communities/documents/${documentId}`, { method: 'DELETE' });
  return okVoid(res, 'Failed to delete document');
}

// ---- Links ----
export async function getCommunityLinks(communityId: string): Promise<CommunityLink[]> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/links`, { cache: 'no-store' });
  return ok(res, 'Failed to load links');
}
export async function postCommunityLink(communityId: string, reference: string, label: string): Promise<CommunityLink> {
  const res = await fetch(`${NOTES_API}/api/communities/${communityId}/links`, {
    method: 'POST', headers: json, body: JSON.stringify({ reference, label }),
  });
  return ok(res, 'Failed to save link');
}
export async function patchCommunityLink(linkId: string, reference: string, label: string): Promise<CommunityLink> {
  const res = await fetch(`${NOTES_API}/api/communities/links/${linkId}`, {
    method: 'PATCH', headers: json, body: JSON.stringify({ reference, label }),
  });
  return ok(res, 'Failed to update link');
}
export async function deleteCommunityLink(linkId: string): Promise<void> {
  const res = await fetch(`${NOTES_API}/api/communities/links/${linkId}`, { method: 'DELETE' });
  return okVoid(res, 'Failed to delete link');
}
