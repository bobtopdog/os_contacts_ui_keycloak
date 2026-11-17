// Documents (uploaded files) and document links for a community.
// Mirrors documentsRepository.ts / linksRepository.ts for contacts.
//
// Who can do what is decided in the routes with getCommunityAccess():
//   view      → anyone for an open community, members only for a closed one
//   add       → members
//   edit/delete → the person who added it (enforced here in SQL)

import { notesQuery } from './notesDb';
import type { CommunityDocument, CommunityLink } from '@/types/communityPages';

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

interface DocumentRow {
  document_id: string; community_id: string; username: string; filename: string;
  mime_type: string; file_size: number; category: string; created_at: Date;
}

// One column list for every query. file_data is deliberately NOT in it:
// list queries stay fast and the bytes are only read for a download.
const DOC_COLUMNS =
  `document_id, community_id, username, filename, mime_type, file_size, category, created_at`;

const toDocument = (r: DocumentRow): CommunityDocument => ({
  documentId: r.document_id, communityId: r.community_id, username: r.username,
  filename: r.filename, mimeType: r.mime_type, fileSize: r.file_size,
  category: r.category ?? '', createdAt: r.created_at.toISOString(),
});

export async function getCommunityDocuments(communityId: string): Promise<CommunityDocument[]> {
  const rows = await notesQuery<DocumentRow>(
    `SELECT ${DOC_COLUMNS} FROM community_documents
     WHERE community_id = $1 ORDER BY created_at DESC`,
    [communityId]
  );
  return rows.map(toDocument);
}

/** Metadata only — used to find which community a document belongs to. */
export async function getCommunityDocumentMeta(documentId: string): Promise<CommunityDocument | null> {
  const rows = await notesQuery<DocumentRow>(
    `SELECT ${DOC_COLUMNS} FROM community_documents WHERE document_id = $1`,
    [documentId]
  );
  return rows.length ? toDocument(rows[0]) : null;
}

export async function getCommunityDocumentData(documentId: string): Promise<Buffer | null> {
  const rows = await notesQuery<{ file_data: Buffer }>(
    `SELECT file_data FROM community_documents WHERE document_id = $1`,
    [documentId]
  );
  return rows.length ? rows[0].file_data : null;
}

export async function createCommunityDocument(
  communityId: string, username: string, filename: string, mimeType: string,
  fileSize: number, category: string, fileData: Buffer
): Promise<CommunityDocument> {
  const rows = await notesQuery<DocumentRow>(
    `INSERT INTO community_documents
       (community_id, username, filename, mime_type, file_size, category, file_data)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${DOC_COLUMNS}`,
    [communityId, username, filename, mimeType, fileSize, category, fileData]
  );
  return toDocument(rows[0]);
}

// Only the uploader can delete
export async function deleteCommunityDocument(documentId: string, username: string): Promise<boolean> {
  const rows = await notesQuery<{ document_id: string }>(
    `DELETE FROM community_documents
     WHERE document_id = $1 AND username = $2 RETURNING document_id`,
    [documentId, username]
  );
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

interface LinkRow {
  link_id: string; community_id: string; username: string; reference: string;
  label: string; created_at: Date; updated_at: Date;
}

const LINK_COLUMNS = `link_id, community_id, username, reference, label, created_at, updated_at`;

const toLink = (r: LinkRow): CommunityLink => ({
  linkId: r.link_id, communityId: r.community_id, username: r.username,
  reference: r.reference, label: r.label,
  createdAt: r.created_at.toISOString(), updatedAt: r.updated_at.toISOString(),
});

export async function getCommunityLinks(communityId: string): Promise<CommunityLink[]> {
  const rows = await notesQuery<LinkRow>(
    `SELECT ${LINK_COLUMNS} FROM community_links
     WHERE community_id = $1 ORDER BY created_at DESC`,
    [communityId]
  );
  return rows.map(toLink);
}

export async function createCommunityLink(
  communityId: string, username: string, reference: string, label: string
): Promise<CommunityLink> {
  const rows = await notesQuery<LinkRow>(
    `INSERT INTO community_links (community_id, username, reference, label)
     VALUES ($1, $2, $3, $4) RETURNING ${LINK_COLUMNS}`,
    [communityId, username, reference, label]
  );
  return toLink(rows[0]);
}

// Only the person who added the link can change it
export async function updateCommunityLink(
  linkId: string, username: string, reference: string, label: string
): Promise<CommunityLink | null> {
  const rows = await notesQuery<LinkRow>(
    `UPDATE community_links SET reference = $1, label = $2
     WHERE link_id = $3 AND username = $4 RETURNING ${LINK_COLUMNS}`,
    [reference, label, linkId, username]
  );
  return rows.length ? toLink(rows[0]) : null;
}

export async function deleteCommunityLink(linkId: string, username: string): Promise<boolean> {
  const rows = await notesQuery<{ link_id: string }>(
    `DELETE FROM community_links WHERE link_id = $1 AND username = $2 RETURNING link_id`,
    [linkId, username]
  );
  return rows.length > 0;
}
