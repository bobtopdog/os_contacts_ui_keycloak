import { NextRequest, NextResponse } from 'next/server';
import {
  getCommunityDocumentMeta, getCommunityDocumentData, deleteCommunityDocument,
} from '@/libs/communityFilesRepository';
import { COMMUNITY_ID, requireCommunityView } from '@/libs/communityGuard';
import { requireUser } from '@/libs/currentUser';

type Ctx = { params: Promise<{ documentId: string }> };

/**
 * GET /api/communities/documents/:documentId — download the file.
 * The same viewing rule as the list applies, checked against the document's
 * own community, so a document id alone is never enough for a closed community.
 */
export async function GET(_r: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { documentId } = await params;
  if (!COMMUNITY_ID.test(documentId)) {
    return NextResponse.json({ error: 'Bad Request', message: 'Invalid document ID.' }, { status: 400 });
  }

  try {
    const meta = await getCommunityDocumentMeta(documentId);
    if (!meta) {
      return NextResponse.json({ error: 'Not Found', message: 'Document not found.' }, { status: 404 });
    }
    const gate = await requireCommunityView(meta.communityId, caller.username);
    if ('response' in gate) return gate.response;

    const data = await getCommunityDocumentData(documentId);
    if (!data) {
      return NextResponse.json({ error: 'Not Found', message: 'Document not found.' }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': meta.mimeType,
        'Content-Disposition': `attachment; filename="${encodeURIComponent(meta.filename)}"`,
        'Content-Length': String(data.length),
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('GET community document download error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}

/** DELETE — only the person who uploaded it. */
export async function DELETE(_r: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { documentId } = await params;
  if (!COMMUNITY_ID.test(documentId)) {
    return NextResponse.json({ error: 'Bad Request', message: 'Invalid document ID.' }, { status: 400 });
  }

  try {
    const deleted = await deleteCommunityDocument(documentId, caller.username);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Forbidden', message: 'Document not found, or you did not upload it.' }, { status: 403 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE community document error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}
