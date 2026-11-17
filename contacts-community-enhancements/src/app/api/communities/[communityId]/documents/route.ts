import { NextRequest, NextResponse } from 'next/server';
import { getCommunityDocuments, createCommunityDocument } from '@/libs/communityFilesRepository';
import {
  MAX_FILE_SIZE_BYTES, isAllowedMimeType, isAllowedExtension,
  isValidCategory, DOCUMENT_CATEGORIES,
} from '@/libs/documentConfig';
import { requireCommunityView, requireCommunityMember } from '@/libs/communityGuard';
import { requireUser } from '@/libs/currentUser';

type Ctx = { params: Promise<{ communityId: string }> };

/** GET — list documents, without the file bytes (open: anyone; closed: members only). */
export async function GET(_r: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { communityId } = await params;
  const gate = await requireCommunityView(communityId, caller.username);
  if ('response' in gate) return gate.response;

  try {
    return NextResponse.json({ data: await getCommunityDocuments(communityId) });
  } catch (err) {
    console.error('GET community documents error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}

/** POST — upload (members only). Multipart form data: category, file. */
export async function POST(request: NextRequest, { params }: Ctx) {
  const caller = await requireUser();
  if ('response' in caller) return caller.response;
  const { communityId } = await params;
  const gate = await requireCommunityMember(communityId, caller.username);
  if ('response' in gate) return gate.response;

  let formData: FormData;
  try { formData = await request.formData(); } catch {
    return NextResponse.json({ error: 'Bad Request', message: 'Invalid form data' }, { status: 400 });
  }

  const category = formData.get('category');
  const file = formData.get('file');

  if (typeof category !== 'string' || !isValidCategory(category)) {
    return NextResponse.json(
      { error: 'Bad Request', message: `A valid category is required. Accepted: ${DOCUMENT_CATEGORIES.join(', ')}.` },
      { status: 400 });
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'Bad Request', message: 'No file provided.' }, { status: 400 });
  }
  if (file.size === 0) {
    return NextResponse.json({ error: 'Bad Request', message: 'The file is empty.' }, { status: 400 });
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json(
      { error: 'Bad Request', message: `File exceeds the 2MB limit (${(file.size / 1024 / 1024).toFixed(1)}MB).` },
      { status: 400 });
  }
  // Same rule as contact documents: accepted by MIME type or by extension
  if (!isAllowedMimeType(file.type) && !isAllowedExtension(file.name)) {
    return NextResponse.json(
      { error: 'Bad Request', message: 'File type not allowed. Accepted: PDF, Word, Excel, MSG, EML.' },
      { status: 400 });
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const document = await createCommunityDocument(
      communityId, caller.username, file.name.slice(0, 255),
      file.type || 'application/octet-stream', file.size, category, buffer);
    return NextResponse.json({ data: document }, { status: 201 });
  } catch (err) {
    console.error('POST community document error:', err);
    return NextResponse.json({ error: 'Internal Server Error', message: 'An unexpected error occurred' }, { status: 500 });
  }
}
