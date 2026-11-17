import { toDateOnly } from './dateOnly';
import { notesQuery } from './notesDb';
import { isClosedClassification } from './communityConfig';
import type {
  CommunityCardData, CommunityDetail, CommunityPoc,
  CommunityNote, CommunityHeadline, CommunityMeeting,
  CommunityJoinRequest, JoinRequestStatus,
} from '@/types/communityPages';

// ---------------------------------------------------------------------------
// Permission helpers
// ---------------------------------------------------------------------------

// A hidden community behaves as if it doesn't exist, so these are false for it.
export async function isCommunityMember(communityId: string, username: string): Promise<boolean> {
  const rows = await notesQuery<{ member_id: string }>(
    `SELECT m.member_id
     FROM community_members m
     JOIN communities c ON c.community_id = m.community_id
     WHERE m.community_id = $1 AND m.username = $2 AND NOT c.hidden`,
    [communityId, username]
  );
  return rows.length > 0;
}

export async function isCommunityCreator(communityId: string, username: string): Promise<boolean> {
  const rows = await notesQuery<{ community_id: string }>(
    `SELECT community_id FROM communities
     WHERE community_id = $1 AND created_by = $2 AND NOT hidden`,
    [communityId, username]
  );
  return rows.length > 0;
}

export interface CommunityAccess {
  name: string;
  classification: string;
  createdBy: string;
  isMember: boolean;
  isCreator: boolean;
  /** Open communities: everyone. Closed communities: members only. */
  canView: boolean;
}

/** Who the user is to this community. null = not found (or hidden). */
export async function getCommunityAccess(
  communityId: string, username: string
): Promise<CommunityAccess | null> {
  const rows = await notesQuery<{
    name: string; classification: string; created_by: string; is_member: boolean;
  }>(
    `SELECT c.name, c.classification, c.created_by,
            EXISTS (SELECT 1 FROM community_members m
                    WHERE m.community_id = c.community_id AND m.username = $2) AS is_member
     FROM communities c
     WHERE c.community_id = $1 AND NOT c.hidden`,
    [communityId, username]
  );
  if (!rows.length) return null;
  const r = rows[0];
  return {
    name: r.name,
    classification: r.classification,
    createdBy: r.created_by,
    isMember: r.is_member,
    isCreator: r.created_by === username,
    canView: r.is_member || !isClosedClassification(r.classification),
  };
}

// ---------------------------------------------------------------------------
// Listing + detail
// ---------------------------------------------------------------------------

interface CardRow {
  community_id: string; name: string; description: string; created_by: string;
  created_at: Date; member_count: string; is_member: boolean; classification: string;
}

// Closed community + not a member → the title is the ONLY thing sent to the browser.
function toCard(r: CardRow, username: string): CommunityCardData {
  const restricted = isClosedClassification(r.classification) && !r.is_member;
  return {
    communityId: r.community_id,
    name: r.name,
    description: restricted ? '' : r.description,
    createdBy: restricted ? '' : r.created_by,
    createdAt: r.created_at.toISOString(),
    memberCount: restricted ? 0 : parseInt(r.member_count, 10),
    isCreator: r.created_by === username,
    isMember: r.is_member,
    classification: r.classification,
    restricted,
  };
}

// ALL visible (not hidden) communities — user's own first, then the rest alphabetically
export async function getAllCommunities(username: string): Promise<CommunityCardData[]> {
  const rows = await notesQuery<CardRow>(
    `SELECT c.community_id, c.name, c.description, c.created_by, c.created_at, c.classification,
            (SELECT COUNT(*)::text FROM community_members m WHERE m.community_id = c.community_id) AS member_count,
            EXISTS (SELECT 1 FROM community_members m
                    WHERE m.community_id = c.community_id AND m.username = $1) AS is_member
     FROM communities c
     WHERE NOT c.hidden
     ORDER BY (c.created_by = $1) DESC, c.name ASC`,
    [username]
  );
  return rows.map((r) => toCard(r, username));
}

export async function getCommunityDetail(
  communityId: string, username: string
): Promise<CommunityDetail | null> {
  const rows = await notesQuery<CardRow & {
    group_id: string | null; group_name: string | null;
    my_request_status: JoinRequestStatus | null; pending_count: string;
  }>(
    `SELECT c.community_id, c.name, c.description, c.created_by, c.created_at, c.classification,
            (SELECT COUNT(*)::text FROM community_members m WHERE m.community_id = c.community_id) AS member_count,
            EXISTS (SELECT 1 FROM community_members m
                    WHERE m.community_id = c.community_id AND m.username = $2) AS is_member,
            g.group_id, g.name AS group_name,
            (SELECT r.status FROM community_join_requests r
             WHERE r.community_id = c.community_id AND r.username = $2
             ORDER BY r.created_at DESC LIMIT 1) AS my_request_status,
            (SELECT COUNT(*)::text FROM community_join_requests r
             WHERE r.community_id = c.community_id AND r.status = 'pending') AS pending_count
     FROM communities c
     LEFT JOIN meeting_groups g ON g.community_id = c.community_id
     WHERE c.community_id = $1 AND NOT c.hidden`,
    [communityId, username]
  );
  if (!rows.length) return null;
  const r = rows[0];
  const card = toCard(r, username);
  return {
    ...card,
    groupId: card.restricted ? null : r.group_id,
    groupName: card.restricted ? null : r.group_name,
    myRequestStatus: r.my_request_status,
    pendingRequestCount: card.isCreator ? parseInt(r.pending_count, 10) : 0,
  };
}

// Create a community AND its email group in one go; creator becomes a
// member of the community and admin of the group.
export async function createCommunityWithGroup(
  name: string, description: string, createdBy: string, classification = 'open'
): Promise<CommunityDetail> {
  const c = (await notesQuery<{ community_id: string }>(
    `INSERT INTO communities (name, description, created_by, classification)
     VALUES ($1, $2, $3, $4) RETURNING community_id`,
    [name, description, createdBy, classification]
  ))[0];

  await notesQuery(
    `INSERT INTO community_members (community_id, username) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [c.community_id, createdBy]
  );

  const g = (await notesQuery<{ group_id: string }>(
    `INSERT INTO meeting_groups (name, created_by, community_id)
     VALUES ($1, $2, $3) RETURNING group_id`,
    [name, createdBy, c.community_id]
  ))[0];

  await notesQuery(
    `INSERT INTO meeting_group_members (group_id, username, role)
     VALUES ($1, $2, 'admin') ON CONFLICT DO NOTHING`,
    [g.group_id, createdBy]
  );

  return (await getCommunityDetail(c.community_id, createdBy))!;
}

// ---------------------------------------------------------------------------
// Edit + hide (owner only)
// ---------------------------------------------------------------------------

// Update title, description and classification. The linked email group is
// renamed to match. Returns null when the caller isn't the owner.
export async function updateCommunity(
  communityId: string, username: string,
  name: string, description: string, classification: string
): Promise<CommunityDetail | null> {
  const rows = await notesQuery<{ community_id: string }>(
    `WITH updated AS (
       UPDATE communities
       SET name = $3, description = $4, classification = $5
       WHERE community_id = $1 AND created_by = $2 AND NOT hidden
       RETURNING community_id
     ), renamed AS (
       UPDATE meeting_groups g SET name = $3
       FROM updated u WHERE g.community_id = u.community_id
     )
     SELECT community_id FROM updated`,
    [communityId, username, name, description, classification]
  );
  if (!rows.length) return null;
  return getCommunityDetail(communityId, username);
}

// "Delete" = hide. Nothing is removed; a database administrator can bring the
// community back by setting hidden = false. Any open membership requests are
// declined so they don't reappear later.
export async function hideCommunity(communityId: string, username: string): Promise<boolean> {
  const rows = await notesQuery<{ community_id: string }>(
    `WITH hidden_now AS (
       UPDATE communities
       SET hidden = true, hidden_at = NOW(), hidden_by = $2
       WHERE community_id = $1 AND created_by = $2 AND NOT hidden
       RETURNING community_id
     ), closed_requests AS (
       UPDATE community_join_requests r
       SET status = 'declined', decided_at = NOW(), decided_by = $2
       FROM hidden_now h
       WHERE r.community_id = h.community_id AND r.status = 'pending'
     )
     SELECT community_id FROM hidden_now`,
    [communityId, username]
  );
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// Membership requests
// ---------------------------------------------------------------------------

interface JoinRequestRow {
  request_id: string; community_id: string; username: string;
  status: JoinRequestStatus; created_at: Date;
}
const toJoinRequest = (r: JoinRequestRow): CommunityJoinRequest => ({
  requestId: r.request_id, communityId: r.community_id, username: r.username,
  status: r.status, createdAt: r.created_at.toISOString(),
});

// Ask to join. Returns null when there is nothing to create: the user is
// already a member, already has a pending request, or the community is hidden.
export async function createJoinRequest(
  communityId: string, username: string
): Promise<CommunityJoinRequest | null> {
  const rows = await notesQuery<JoinRequestRow>(
    `INSERT INTO community_join_requests (community_id, username)
     SELECT c.community_id, $2::varchar
     FROM communities c
     WHERE c.community_id = $1 AND NOT c.hidden
       AND NOT EXISTS (SELECT 1 FROM community_members m
                       WHERE m.community_id = c.community_id AND m.username = $2::varchar)
     ON CONFLICT (community_id, username) WHERE status = 'pending' DO NOTHING
     RETURNING request_id, community_id, username, status, created_at`,
    [communityId, username]
  );
  return rows.length ? toJoinRequest(rows[0]) : null;
}

// Pending requests — only returned to the community's owner (null otherwise)
export async function getPendingJoinRequests(
  communityId: string, username: string
): Promise<CommunityJoinRequest[] | null> {
  if (!(await isCommunityCreator(communityId, username))) return null;
  const rows = await notesQuery<JoinRequestRow>(
    `SELECT request_id, community_id, username, status, created_at
     FROM community_join_requests
     WHERE community_id = $1 AND status = 'pending'
     ORDER BY created_at ASC`,
    [communityId]
  );
  return rows.map(toJoinRequest);
}

// Approve or decline — owner only, and only while the request is pending.
// Approving adds the requester as a member in the same statement.
export async function decideJoinRequest(
  requestId: string, ownerUsername: string, approve: boolean
): Promise<{ communityId: string; communityName: string; username: string } | null> {
  const rows = await notesQuery<{ community_id: string; name: string; username: string }>(
    `WITH decided AS (
       UPDATE community_join_requests r
       SET status = CASE WHEN $3::boolean THEN 'approved' ELSE 'declined' END,
           decided_at = NOW(), decided_by = $2
       FROM communities c
       WHERE r.request_id = $1 AND r.status = 'pending'
         AND c.community_id = r.community_id AND c.created_by = $2 AND NOT c.hidden
       RETURNING r.community_id, r.username, c.name
     ), added AS (
       INSERT INTO community_members (community_id, username)
       SELECT community_id, username FROM decided WHERE $3::boolean
       ON CONFLICT DO NOTHING
     )
     SELECT community_id, name, username FROM decided`,
    [requestId, ownerUsername, approve]
  );
  if (!rows.length) return null;
  return { communityId: rows[0].community_id, communityName: rows[0].name, username: rows[0].username };
}

// ---------------------------------------------------------------------------
// PoC
// ---------------------------------------------------------------------------

export async function getCommunityPocs(communityId: string): Promise<CommunityPoc[]> {
  const rows = await notesQuery<{ poc_id: string; community_id: string; username: string; created_at: Date }>(
    `SELECT poc_id, community_id, username, created_at FROM community_poc
     WHERE community_id = $1 ORDER BY created_at ASC`,
    [communityId]
  );
  return rows.map((r) => ({
    pocId: r.poc_id, communityId: r.community_id, username: r.username,
    createdAt: r.created_at.toISOString(),
  }));
}

export async function addCommunityPoc(communityId: string, username: string): Promise<boolean> {
  const rows = await notesQuery<{ poc_id: string }>(
    `INSERT INTO community_poc (community_id, username) VALUES ($1, $2)
     ON CONFLICT DO NOTHING RETURNING poc_id`,
    [communityId, username]
  );
  return rows.length > 0;
}

export async function removeCommunityPoc(communityId: string, username: string): Promise<boolean> {
  const rows = await notesQuery<{ poc_id: string }>(
    `DELETE FROM community_poc WHERE community_id = $1 AND username = $2 RETURNING poc_id`,
    [communityId, username]
  );
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// Private notes (one per user per community, author-only visibility)
// ---------------------------------------------------------------------------

interface NoteRow {
  note_id: string; community_id: string; username: string; comment: string;
  created_at: Date; updated_at: Date;
}
const toNote = (r: NoteRow): CommunityNote => ({
  noteId: r.note_id, communityId: r.community_id, username: r.username,
  comment: r.comment, createdAt: r.created_at.toISOString(), updatedAt: r.updated_at.toISOString(),
});

export async function getMyCommunityNote(communityId: string, username: string): Promise<CommunityNote | null> {
  const rows = await notesQuery<NoteRow>(
    `SELECT note_id, community_id, username, comment, created_at, updated_at
     FROM community_notes WHERE community_id = $1 AND username = $2`,
    [communityId, username]
  );
  return rows.length ? toNote(rows[0]) : null;
}

export async function createCommunityNote(
  communityId: string, username: string, comment: string
): Promise<CommunityNote | null> {
  const rows = await notesQuery<NoteRow>(
    `INSERT INTO community_notes (community_id, username, comment) VALUES ($1, $2, $3)
     ON CONFLICT DO NOTHING
     RETURNING note_id, community_id, username, comment, created_at, updated_at`,
    [communityId, username, comment]
  );
  return rows.length ? toNote(rows[0]) : null;   // null = already has one
}

export async function updateCommunityNote(
  noteId: string, username: string, comment: string
): Promise<CommunityNote | null> {
  const rows = await notesQuery<NoteRow>(
    `UPDATE community_notes SET comment = $1 WHERE note_id = $2 AND username = $3
     RETURNING note_id, community_id, username, comment, created_at, updated_at`,
    [comment, noteId, username]
  );
  return rows.length ? toNote(rows[0]) : null;
}

export async function deleteCommunityNote(noteId: string, username: string): Promise<boolean> {
  const rows = await notesQuery<{ note_id: string }>(
    `DELETE FROM community_notes WHERE note_id = $1 AND username = $2 RETURNING note_id`,
    [noteId, username]
  );
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// Headlines (shared, visible to all; author edits/deletes own)
// ---------------------------------------------------------------------------

interface HeadlineRow {
  headline_id: string; community_id: string; username: string; title: string; body: string;
  created_at: Date; updated_at: Date;
}
const toHeadline = (r: HeadlineRow): CommunityHeadline => ({
  headlineId: r.headline_id, communityId: r.community_id, username: r.username,
  title: r.title, body: r.body,
  createdAt: r.created_at.toISOString(), updatedAt: r.updated_at.toISOString(),
});

export async function getCommunityHeadlines(communityId: string): Promise<CommunityHeadline[]> {
  const rows = await notesQuery<HeadlineRow>(
    `SELECT headline_id, community_id, username, title, body, created_at, updated_at
     FROM community_headlines WHERE community_id = $1 ORDER BY created_at DESC`,
    [communityId]
  );
  return rows.map(toHeadline);
}

export async function createCommunityHeadline(
  communityId: string, username: string, title: string, body: string
): Promise<CommunityHeadline> {
  const rows = await notesQuery<HeadlineRow>(
    `INSERT INTO community_headlines (community_id, username, title, body)
     VALUES ($1, $2, $3, $4)
     RETURNING headline_id, community_id, username, title, body, created_at, updated_at`,
    [communityId, username, title, body]
  );
  return toHeadline(rows[0]);
}

export async function updateCommunityHeadline(
  headlineId: string, username: string, title: string, body: string
): Promise<CommunityHeadline | null> {
  const rows = await notesQuery<HeadlineRow>(
    `UPDATE community_headlines SET title = $1, body = $2
     WHERE headline_id = $3 AND username = $4
     RETURNING headline_id, community_id, username, title, body, created_at, updated_at`,
    [title, body, headlineId, username]
  );
  return rows.length ? toHeadline(rows[0]) : null;
}

export async function deleteCommunityHeadline(headlineId: string, username: string): Promise<boolean> {
  const rows = await notesQuery<{ headline_id: string }>(
    `DELETE FROM community_headlines WHERE headline_id = $1 AND username = $2 RETURNING headline_id`,
    [headlineId, username]
  );
  return rows.length > 0;
}

// ---------------------------------------------------------------------------
// Meetings tagged with this community (for the calendar)
// ---------------------------------------------------------------------------

export async function getCommunityMeetings(communityId: string): Promise<CommunityMeeting[]> {
  const rows = await notesQuery<{
    meeting_id: string; contact_id: string; meeting_date: Date; title: string | null; username: string;
  }>(
    `SELECT m.meeting_id, m.contact_id, m.meeting_date, m.title, m.username
     FROM community_meeting_tags t
     JOIN contact_meetings m ON m.meeting_id = t.meeting_id
     WHERE t.community_id = $1
     ORDER BY m.meeting_date ASC`,
    [communityId]
  );
  return rows.map((r) => ({
    meetingId: r.meeting_id,
    contactId: r.contact_id,
    //meetingDate: r.meeting_date.toISOString().split('T')[0],
    meetingDate: toDateOnly(r.meeting_date),
    title: r.title ?? '',
    username: r.username,
  }));
}

// ---------------------------------------------------------------------------
// Email group members for a community (for auto-notify on meeting tag)
// ---------------------------------------------------------------------------

export async function getCommunityGroupMembers(
  communityId: string
): Promise<{ groupName: string; usernames: string[] } | null> {
  const rows = await notesQuery<{ name: string; username: string }>(
    `SELECT g.name, gm.username
     FROM meeting_groups g
     JOIN meeting_group_members gm ON gm.group_id = g.group_id
     WHERE g.community_id = $1`,
    [communityId]
  );
  if (!rows.length) return null;
  return { groupName: rows[0].name, usernames: rows.map((r) => r.username) };
}
