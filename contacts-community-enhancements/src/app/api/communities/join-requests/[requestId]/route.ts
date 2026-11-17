import { NextRequest, NextResponse } from 'next/server';
import { decideJoinRequest } from '@/libs/communityPagesRepository';
import { notifyRequesterOfDecision } from '@/libs/communityNotify';
import { COMMUNITY_ID } from '@/libs/communityGuard';
import { requireUser } from '@/libs/currentUser';

/**
 * PATCH /api/communities/join-requests/:requestId
 * Body: { decision: 'approve' | 'decline' }
 * Only the community's owner, and only while the request is still pending.
 * Approving adds the requester as a member.
 */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ requestId: string }> }) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { requestId } = await params;
  if (!COMMUNITY_ID.test(requestId)) {
    return NextResponse.json({ error: 'Bad Request', message: 'Invalid request ID.' }, { status: 400 });
  }

  let body: { decision?: unknown };
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: 'Bad Request', message: 'Invalid JSON body' }, { status: 400 });
  }
  if (body.decision !== 'approve' && body.decision !== 'decline') {
    return NextResponse.json(
      { error: 'Bad Request', message: "decision must be 'approve' or 'decline'." }, { status: 400 });
  }
  const approve = body.decision === 'approve';

  try {
    const decided = await decideJoinRequest(requestId, caller.username, approve);
    if (!decided) {
      // Not the owner, already decided, or no such request: same answer for all
      return NextResponse.json(
        { error: 'Not Found', message: 'Request not found, already decided, or not yours to decide.' },
        { status: 404 });
    }
    notifyRequesterOfDecision({
      communityId: decided.communityId,
      communityName: decided.communityName,
      requester: decided.username,
      approved: approve,
    });
    return NextResponse.json({ success: true, approved: approve });
  } catch (err) {
    console.error('PATCH join request error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}
