import { NextRequest, NextResponse } from 'next/server';
import { getCommunityLinks, createCommunityLink } from '@/libs/communityFilesRepository';
import { requireCommunityView, requireCommunityMember } from '@/libs/communityGuard';
import { requireUser } from '@/libs/currentUser';

type Ctx = { params: Promise<{ communityId: string }> };

const MAX_REFERENCE = 2000;
const MAX_LABEL = 255;

/** GET — list links (open: anyone; closed: members only). */
export async function GET(_r: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { communityId } = await params;
  const gate = await requireCommunityView(communityId, caller.username);
  if ('response' in gate) return gate.response;

  try {
    return NextResponse.json({ data: await getCommunityLinks(communityId) });
  } catch (err) {
    console.error('GET community links error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}

/** POST — add a link (members only). Body: { reference, label? } */
export async function POST(request: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { communityId } = await params;
  const gate = await requireCommunityMember(communityId, caller.username);
  if ('response' in gate) return gate.response;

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
    const link = await createCommunityLink(communityId, caller.username, reference, label);
    return NextResponse.json({ data: link }, { status: 201 });
  } catch (err) {
    console.error('POST community link error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}
