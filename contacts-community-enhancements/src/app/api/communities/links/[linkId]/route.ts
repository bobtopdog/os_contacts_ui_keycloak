import { NextRequest, NextResponse } from 'next/server';
import { updateCommunityLink, deleteCommunityLink } from '@/libs/communityFilesRepository';
import { COMMUNITY_ID } from '@/libs/communityGuard';
import { requireUser } from '@/libs/currentUser';

type Ctx = { params: Promise<{ linkId: string }> };

const MAX_REFERENCE = 2000;
const MAX_LABEL = 255;

/** PATCH — only the person who added the link. Body: { reference, label? } */
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { linkId } = await params;
  if (!COMMUNITY_ID.test(linkId)) {
    return NextResponse.json({ error: 'Bad Request', message: 'Invalid link ID.' }, { status: 400 });
  }

  let body: { reference?: unknown; label?: unknown };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: 'Bad Request', message: 'Invalid JSON body' }, { status: 400 });
  }
  const reference = typeof body.reference === 'string' ? body.reference.trim() : '';
  const label = typeof body.label === 'string' ? body.label.trim() : '';
  if (!reference || reference.length > MAX_REFERENCE || label.length > MAX_LABEL) {
    return NextResponse.json(
      { error: 'Bad Request', message: 'A reference is required (label is optional).' }, { status: 400 });
  }

  try {
    const link = await updateCommunityLink(linkId, caller.username, reference, label);
    if (!link) {
      return NextResponse.json(
        { error: 'Forbidden', message: 'Link not found, or you did not add it.' }, { status: 403 });
    }
    return NextResponse.json({ data: link });
  } catch (err) {
    console.error('PATCH community link error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}

/** DELETE — only the person who added the link. */
export async function DELETE(_r: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { linkId } = await params;
  if (!COMMUNITY_ID.test(linkId)) {
    return NextResponse.json({ error: 'Bad Request', message: 'Invalid link ID.' }, { status: 400 });
  }

  try {
    const deleted = await deleteCommunityLink(linkId, caller.username);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Forbidden', message: 'Link not found, or you did not add it.' }, { status: 403 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE community link error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}
