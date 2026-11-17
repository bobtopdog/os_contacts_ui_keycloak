'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getCommunityLinks, postCommunityLink, patchCommunityLink, deleteCommunityLink,
} from '@/libs/communityPagesApi';
import type { CommunityLink } from '@/types/communityPages';

interface Props { communityId: string; username: string; isMember: boolean; }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Only http(s) references become clickable. Anything else is shown as text. */
function isWebAddress(reference: string): boolean {
  return /^https?:\/\//i.test(reference);
}

function LinkRow({ l, username, onChanged }: { l: CommunityLink; username: string; onChanged: () => void }) {
  const isMine = l.username === username;
  const [editing, setEditing] = useState(false);
  const [reference, setReference] = useState(l.reference);
  const [label, setLabel] = useState(l.label);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true); setError('');
    try { await patchCommunityLink(l.linkId, reference.trim(), label.trim()); setEditing(false); onChanged(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed'); }
    finally { setBusy(false); }
  }
  async function remove() {
    setBusy(true); setError('');
    try { await deleteCommunityLink(l.linkId); onChanged(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed'); setBusy(false); setConfirmDelete(false); }
  }

  return (
    <div className="py-2 border-bottom">
      {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}
      {!editing && (
        <div className="d-flex justify-content-between align-items-start gap-2">
          <div className="small" style={{ minWidth: 0 }}>
            {l.label && <div className="fw-medium">🔗 {l.label}</div>}
            <div className="text-break">
              {isWebAddress(l.reference)
                ? <a href={l.reference} target="_blank" rel="noopener noreferrer">{l.reference}</a>
                : <code>{l.reference}</code>}
            </div>
            <div className="text-muted">👤 {l.username} &middot; {formatDate(l.createdAt)}</div>
          </div>
          {isMine && (
            confirmDelete ? (
              <span className="d-flex gap-1 flex-shrink-0">
                <button className="btn btn-danger btn-sm py-0" onClick={remove} disabled={busy}>{busy ? '…' : 'Delete'}</button>
                <button className="btn btn-outline-secondary btn-sm py-0" onClick={() => setConfirmDelete(false)} disabled={busy}>Cancel</button>
              </span>
            ) : (
              <span className="d-flex gap-1 flex-shrink-0">
                <button className="btn btn-outline-secondary btn-sm py-0" onClick={() => setEditing(true)} title="Edit link">✏️</button>
                <button className="btn btn-outline-danger btn-sm py-0" onClick={() => setConfirmDelete(true)} title="Delete link">🗑️</button>
              </span>
            )
          )}
        </div>
      )}
      {editing && (
        <>
          <input className="form-control form-control-sm mb-2" placeholder="Reference *" value={reference} onChange={(e) => setReference(e.target.value)} disabled={busy} />
          <input className="form-control form-control-sm mb-2" placeholder="Label (optional)" value={label} onChange={(e) => setLabel(e.target.value)} disabled={busy} />
          <div className="d-flex justify-content-end gap-2">
            <button className="btn btn-outline-secondary btn-sm" onClick={() => { setEditing(false); setReference(l.reference); setLabel(l.label); }} disabled={busy}>Cancel</button>
            <button className="btn btn-primary btn-sm" onClick={save} disabled={!reference.trim() || busy}>{busy ? 'Saving…' : 'Save'}</button>
          </div>
        </>
      )}
    </div>
  );
}

/** Document links for a community. Members add; the person who added one can edit or delete it. */
export default function CommunityLinks({ communityId, username, isMember }: Props) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { data: links, isLoading, isError } = useQuery<CommunityLink[]>({
    queryKey: ['community-links', communityId],
    queryFn: () => getCommunityLinks(communityId),
  });
  function refresh() { queryClient.invalidateQueries({ queryKey: ['community-links', communityId] }); }

  async function add() {
    setBusy(true); setError('');
    try {
      await postCommunityLink(communityId, reference.trim(), label.trim());
      setReference(''); setLabel(''); setOpen(false); refresh();
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed'); }
    finally { setBusy(false); }
  }

  return (
    <div className="card border-0 shadow-sm mb-4">
      <div className="card-header bg-white border-bottom py-2 d-flex justify-content-between align-items-center">
        <h6 className="fw-semibold mb-0">
          🔗 Linked documents {links && <span className="badge bg-secondary rounded-pill ms-1">{links.length}</span>}
        </h6>
        {isMember && !open && <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>+ Add link</button>}
      </div>
      <div className="card-body py-2">
        {open && (
          <div className="card border-0 bg-light mb-3">
            <div className="card-body py-2">
              <input className="form-control form-control-sm mb-2" placeholder="Document reference *" value={reference} onChange={(e) => setReference(e.target.value)} disabled={busy} autoFocus />
              <input className="form-control form-control-sm mb-2" placeholder="Label (optional)" value={label} onChange={(e) => setLabel(e.target.value)} disabled={busy} />
              {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}
              <div className="d-flex justify-content-end gap-2">
                <button className="btn btn-outline-secondary btn-sm" onClick={() => { setOpen(false); setError(''); }} disabled={busy}>Cancel</button>
                <button className="btn btn-primary btn-sm" onClick={add} disabled={!reference.trim() || busy}>{busy ? 'Saving…' : 'Add'}</button>
              </div>
            </div>
          </div>
        )}
        {isLoading && <span className="spinner-border spinner-border-sm text-muted" />}
        {isError && <p className="text-muted small mb-0">Could not load links.</p>}
        {links && links.length === 0 && <p className="text-muted small mb-0">No linked documents yet.</p>}
        {links?.map((l) => <LinkRow key={l.linkId} l={l} username={username} onChanged={refresh} />)}
      </div>
    </div>
  );
}
