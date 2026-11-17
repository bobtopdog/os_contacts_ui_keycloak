'use client';

import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getCommunityDocuments, uploadCommunityDocument, deleteCommunityDocument,
  communityDocumentDownloadUrl,
} from '@/libs/communityPagesApi';
import {
  DOCUMENT_CATEGORIES, FILE_INPUT_ACCEPT, MAX_FILE_SIZE_BYTES,
  isAllowedExtension, formatFileSize, fileIcon,
} from '@/libs/documentConfig';
import type { CommunityDocument } from '@/types/communityPages';

interface Props { communityId: string; username: string; isMember: boolean; }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function DocumentRow({ d, username, onChanged }: { d: CommunityDocument; username: string; onChanged: () => void }) {
  const isMine = d.username === username;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    setBusy(true); setError('');
    try { await deleteCommunityDocument(d.documentId); onChanged(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed'); setBusy(false); setConfirmDelete(false); }
  }

  return (
    <div className="py-2 border-bottom">
      {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}
      <div className="d-flex justify-content-between align-items-start gap-2">
        <div className="small" style={{ minWidth: 0 }}>
          <a href={communityDocumentDownloadUrl(d.documentId)} className="fw-medium text-break" download>
            {fileIcon(d.filename)} {d.filename}
          </a>
          {d.category && <span className="badge bg-secondary rounded-pill ms-2">{d.category}</span>}
          <div className="text-muted">
            {formatFileSize(d.fileSize)} &middot; 👤 {d.username} &middot; {formatDate(d.createdAt)}
          </div>
        </div>
        {isMine && (
          confirmDelete ? (
            <span className="d-flex gap-1 flex-shrink-0">
              <button className="btn btn-danger btn-sm py-0" onClick={remove} disabled={busy}>{busy ? '…' : 'Delete'}</button>
              <button className="btn btn-outline-secondary btn-sm py-0" onClick={() => setConfirmDelete(false)} disabled={busy}>Cancel</button>
            </span>
          ) : (
            <button className="btn btn-outline-danger btn-sm py-0 flex-shrink-0" onClick={() => setConfirmDelete(true)} title="Delete document">🗑️</button>
          )
        )}
      </div>
    </div>
  );
}

/** Uploaded documents for a community. Members upload; the uploader can delete. */
export default function CommunityDocuments({ communityId, username, isMember }: Props) {
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { data: documents, isLoading, isError } = useQuery<CommunityDocument[]>({
    queryKey: ['community-documents', communityId],
    queryFn: () => getCommunityDocuments(communityId),
  });
  function refresh() { queryClient.invalidateQueries({ queryKey: ['community-documents', communityId] }); }

  function close() {
    setOpen(false); setFile(null); setCategory(''); setError('');
    if (fileInput.current) fileInput.current.value = '';
  }

  function choose(f: File | null) {
    setError('');
    if (f && f.size > MAX_FILE_SIZE_BYTES) {
      setError(`That file is ${formatFileSize(f.size)}. The limit is ${formatFileSize(MAX_FILE_SIZE_BYTES)}.`);
      setFile(null); return;
    }
    if (f && !isAllowedExtension(f.name)) {
      setError('File type not allowed. Accepted: PDF, Word, Excel, MSG, EML.');
      setFile(null); return;
    }
    setFile(f);
  }

  async function upload() {
    if (!file || !category) return;
    setBusy(true); setError('');
    try { await uploadCommunityDocument(communityId, file, category); close(); refresh(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Upload failed'); }
    finally { setBusy(false); }
  }

  return (
    <div className="card border-0 shadow-sm mb-4">
      <div className="card-header bg-white border-bottom py-2 d-flex justify-content-between align-items-center">
        <h6 className="fw-semibold mb-0">
          📎 Documents {documents && <span className="badge bg-secondary rounded-pill ms-1">{documents.length}</span>}
        </h6>
        {isMember && !open && <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>+ Upload</button>}
      </div>
      <div className="card-body py-2">
        {open && (
          <div className="card border-0 bg-light mb-3">
            <div className="card-body py-2">
              <input
                ref={fileInput} type="file" className="form-control form-control-sm mb-2"
                accept={FILE_INPUT_ACCEPT} disabled={busy} aria-label="Choose a file"
                onChange={(e) => choose(e.target.files?.[0] ?? null)}
              />
              <select
                className="form-select form-select-sm mb-2" value={category} disabled={busy}
                onChange={(e) => setCategory(e.target.value)} aria-label="Document category"
              >
                <option value="">Select a category *</option>
                {DOCUMENT_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <div className="form-text mb-2">PDF, Word, Excel, MSG or EML, up to {formatFileSize(MAX_FILE_SIZE_BYTES)}.</div>
              {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}
              <div className="d-flex justify-content-end gap-2">
                <button className="btn btn-outline-secondary btn-sm" onClick={close} disabled={busy}>Cancel</button>
                <button className="btn btn-primary btn-sm" onClick={upload} disabled={!file || !category || busy}>
                  {busy ? 'Uploading…' : 'Upload'}
                </button>
              </div>
            </div>
          </div>
        )}
        {isLoading && <span className="spinner-border spinner-border-sm text-muted" />}
        {isError && <p className="text-muted small mb-0">Could not load documents.</p>}
        {documents && documents.length === 0 && <p className="text-muted small mb-0">No documents yet.</p>}
        {documents?.map((d) => <DocumentRow key={d.documentId} d={d} username={username} onChanged={refresh} />)}
      </div>
    </div>
  );
}
