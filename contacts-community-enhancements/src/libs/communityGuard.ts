// SERVER ONLY — one check for "may this user see inside this community?"
//
// Use at the top of every route that returns community content:
//
//   const gate = await requireCommunityView(communityId, caller.username);
//   if ('response' in gate) return gate.response;
//   // gate.access.isMember / isCreator are available from here on
//
// Open community   → everyone signed in can view.
// Closed community → members only (403 for everyone else).
// Hidden or unknown community → 404, for everyone.

import { NextResponse } from 'next/server';
import { getCommunityAccess, type CommunityAccess } from './communityPagesRepository';

export const COMMUNITY_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(status: number, error: string, message: string) {
  return { response: NextResponse.json({ error, message }, { status }) };
}

/** Community exists and isn't hidden. Says nothing about whether the caller may view it. */
export async function requireCommunity(
  communityId: string, username: string
): Promise<{ access: CommunityAccess } | { response: NextResponse }> {
  if (!COMMUNITY_ID.test(communityId)) return fail(400, 'Bad Request', 'Invalid community ID.');
  const access = await getCommunityAccess(communityId, username);
  if (!access) return fail(404, 'Not Found', 'Community not found.');
  return { access };
}

/** As requireCommunity, and the caller is allowed to see its content. */
export async function requireCommunityView(
  communityId: string, username: string
): Promise<{ access: CommunityAccess } | { response: NextResponse }> {
  const gate = await requireCommunity(communityId, username);
  if ('response' in gate) return gate;
  if (!gate.access.canView) {
    return fail(403, 'Forbidden', 'This is a closed community. Only members can see its content.');
  }
  return gate;
}

/** As requireCommunity, and the caller is a member. */
export async function requireCommunityMember(
  communityId: string, username: string
): Promise<{ access: CommunityAccess } | { response: NextResponse }> {
  const gate = await requireCommunity(communityId, username);
  if ('response' in gate) return gate;
  if (!gate.access.isMember) {
    return fail(403, 'Forbidden', 'Only community members can do this.');
  }
  return gate;
}
