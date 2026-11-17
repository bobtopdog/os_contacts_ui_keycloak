import { NextRequest, NextResponse } from 'next/server';
import { createJoinRequest, getPendingJoinRequests } from '@/libs/communityPagesRepository';
import { notifyOwnerOfJoinRequest } from '@/libs/communityNotify';
import { requireCommunity } from '@/libs/communityGuard';
import { requireUser } from '@/libs/currentUser';

type Ctx = { params: Promise<{ communityId: string }> };

/** GET — pending membership requests. Owner only. */
export async function GET(_r: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { communityId } = await params;
  const gate = await requireCommunity(communityId, caller.username);
  if ('response' in gate) return gate.response;

  try {
    const requests = await getPendingJoinRequests(communityId, caller.username);
    if (!requests) {
      return NextResponse.json(
        { error: 'Forbidden', message: 'Only the owner can see membership requests.' }, { status: 403 });
    }
    return NextResponse.json({ data: requests });
  } catch (err) {
    console.error('GET join requests error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}

/** POST — the caller asks to join. No body: the requester is always the signed-in user. */
export async function POST(_r: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { communityId } = await params;
  const gate = await requireCommunity(communityId, caller.username);
  if ('response' in gate) return gate.response;
  if (gate.access.isMember) {
    return NextResponse.json(
      { error: 'Conflict', message: 'You are already a member of this community.' }, { status: 409 });
  }

  try {
    const created = await createJoinRequest(communityId, caller.username);
    if (!created) {
      return NextResponse.json(
        { error: 'Conflict', message: 'You have already asked to join. The owner has not decided yet.' },
        { status: 409 });
    }
    notifyOwnerOfJoinRequest({
      communityId,
      communityName: gate.access.name,
      owner: gate.access.createdBy,
      requester: caller.username,
    });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    console.error('POST join request error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}
