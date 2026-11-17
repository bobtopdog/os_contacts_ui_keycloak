import { NextRequest, NextResponse } from 'next/server';
import { getCommunityMembers } from '@/libs/communitiesRepository';
import { updateCommunity, hideCommunity } from '@/libs/communityPagesRepository';
import { isValidClassification } from '@/libs/communityConfig';
import { requireCommunity, requireCommunityView } from '@/libs/communityGuard';
import { requireUser } from '@/libs/currentUser';

type Ctx = { params: Promise<{ communityId: string }> };

const MAX_NAME = 255;

/**
 * GET /api/communities/:communityId
 * Returns the community's members (open: anyone; closed: members only).
 */
export async function GET(_request: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { communityId } = await params;
  const gate = await requireCommunityView(communityId, caller.username);
  if ('response' in gate) return gate.response;

  try {
    const members = await getCommunityMembers(communityId);
    return NextResponse.json({ data: members });
  } catch (err) {
    console.error('GET community members error:', err);
    return NextResponse.json(
      { error: 'Internal Server Error', message: 'An unexpected error occurred' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/communities/:communityId
 * Body: { name, description, classification }
 * Only the owner can edit. The linked email group is renamed to match.
 */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { communityId } = await params;
  const gate = await requireCommunity(communityId, caller.username);
  if ('response' in gate) return gate.response;
  if (!gate.access.isCreator) {
    return NextResponse.json(
      { error: 'Forbidden', message: 'Only the owner can edit this community.' }, { status: 403 });
  }

  let body: { name?: unknown; description?: unknown; classification?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Bad Request', message: 'Invalid JSON body' }, { status: 400 });
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';

  if (!name || name.length > MAX_NAME) {
    return NextResponse.json(
      { error: 'Bad Request', message: `A title is required (up to ${MAX_NAME} characters).` }, { status: 400 });
  }
  if (!isValidClassification(body.classification)) {
    return NextResponse.json(
      { error: 'Bad Request', message: 'A valid classification is required.' }, { status: 400 });
  }

  try {
    const updated = await updateCommunity(
      communityId, caller.username, name, description, body.classification);
    if (!updated) {
      return NextResponse.json(
        { error: 'Forbidden', message: 'Only the owner can edit this community.' }, { status: 403 });
    }
    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error('PATCH community error:', err);
    return NextResponse.json(
      { error: 'Internal Server Error', message: 'An unexpected error occurred' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/communities/:communityId
 * Only the owner. This HIDES the community rather than deleting it: nothing
 * is removed, and a database administrator can restore it (hidden = false).
 */
export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { communityId } = await params;
  const gate = await requireCommunity(communityId, caller.username);
  if ('response' in gate) return gate.response;

  try {
    const hidden = await hideCommunity(communityId, caller.username);
    if (!hidden) {
      return NextResponse.json(
        { error: 'Forbidden', message: 'Only the owner can remove this community.' },
        { status: 403 }
      );
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE (hide) community error:', err);
    return NextResponse.json(
      { error: 'Internal Server Error', message: 'An unexpected error occurred' },
      { status: 500 }
    );
  }
}
