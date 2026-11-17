'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getCommunityLinks, postCommunityLink, patchCommunityLink, deleteCommunityLink,
} from '@/libs/communityPagesApi';
import type { CommunityLink } from '@/types/communityPages';

// Same OpenText base as ContactLinks: the stored reference is appended to it.
const OPENTEXT_BASE = process.env.NEXT_PUBLIC_OPENTEXT_BASE_URL ?? '';

function buildUrl(reference: string) {
  return `${OPENTEXT_BASE}${reference}`;
}

/** Only web addresses become clickable, so a typed "javascript:" reference can never run. */
function isWebUrl(url: string) {
  return /^https?:\/\//i.test(url);
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

interface Props { communityId: string; username: string; isMember: boolean; }

// ---------------------------------------------------------------------------
// LinkCard — view / edit / delete for one link
// ---------------------------------------------------------------------------
function LinkCard({
  link, currentUsername, onChanged,
}: {
  link: CommunityLink;
  currentUsername: string;
  onChanged: () => void;
}) {
  const isOwner = link.username === currentUsername;

  const [isEditing, setIsEditing] = useState(false);
  const [editReference, setEditReference] = useState('');
  const [editLabel, setEditLabel] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Load the link's current values each time edit opens, so the form is never stale
  function startEdit() {
    setEditReference(link.reference);
    setEditLabel(link.label);
    setError('');
    setIsEditing(true);
  }

  async function handleSave() {
    if (!editReference.trim()) return;
    setBusy(true);
    setError('');
    try {
      await patchCommunityLink(link.linkId, editReference.trim(), editLabel.trim());
      setIsEditing(false);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update link');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    setBusy(true);
    setError('');
    try {
      await deleteCommunityLink(link.linkId);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete link');
      setBusy(false);
      setConfirmDelete(false);
    }
  }

  const url = buildUrl(link.reference);

  return (
    <div className={`card border-0 mb-2 ${isOwner ? 'bg-primary bg-opacity-10' : 'bg-light'}`}>
      <div className="card-body py-2 px-3">

        {/* ---------------- View mode ---------------- */}
        {!isEditing && !confirmDelete && (
          <>
            <div className="d-flex justify-content-between align-items-start gap-2">
              <div className="overflow-hidden">
                {isWebUrl(url) ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="fw-medium text-decoration-none text-truncate d-block"
                  >
                    🔗 {link.label || link.reference}
                  </a>
                ) : (
                  <span className="fw-medium text-truncate d-block">🔗 {link.label || link.reference}</span>
                )}
                {link.label && (
                  <small className="text-muted d-block text-truncate">{link.reference}</small>
                )}
              </div>
              {isOwner && (
                <div className="d-flex gap-1 flex-shrink-0">
                  <button className="btn btn-outline-secondary btn-sm py-0" onClick={startEdit} title="Edit">
                    ✏️
                  </button>
                  <button className="btn btn-outline-danger btn-sm py-0" onClick={() => setConfirmDelete(true)} title="Delete">
                    🗑️
                  </button>
                </div>
              )}
            </div>

            <small className="text-muted d-block mt-1">
              👤 <strong>{link.username}</strong>
              {isOwner && <span className="badge bg-primary ms-1 rounded-pill">you</span>}
              {' '}&middot;{' '}{formatDate(link.createdAt)}
            </small>
          </>
        )}

        {/* ---------------- Edit mode ---------------- */}
        {isEditing && (
          <>
            <div className="row g-2 mb-2">
              <div className="col-12 col-md-6">
                <label className="form-label small fw-medium mb-1">Reference *</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={editReference}
                  onChange={(e) => setEditReference(e.target.value)}
                  disabled={busy}
                />
              </div>
              <div className="col-12 col-md-6">
                <label className="form-label small fw-medium mb-1">Label</label>
                <input
                  type="text"
                  className="form-control form-control-sm"
                  value={editLabel}
                  onChange={(e) => setEditLabel(e.target.value)}
                  disabled={busy}
                />
              </div>
            </div>

            {editReference.trim() && (
              <small className="text-muted d-block mb-2 text-truncate">
                Preview: {buildUrl(editReference.trim())}
              </small>
            )}

            {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}

            <div className="d-flex justify-content-end gap-2">
              <button className="btn btn-outline-secondary btn-sm" onClick={() => setIsEditing(false)} disabled={busy}>
                Cancel
              </button>
              <button className="btn btn-primary btn-sm" onClick={handleSave} disabled={!editReference.trim() || busy}>
                {busy ? <><span className="spinner-border spinner-border-sm me-1" />Saving…</> : 'Save changes'}
              </button>
            </div>
          </>
        )}

        {/* ---------------- Delete confirmation ---------------- */}
        {confirmDelete && (
          <>
            <p className="mb-2 text-danger fw-medium small">Delete this link? This cannot be undone.</p>
            {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}
            <div className="d-flex justify-content-end gap-2">
              <button className="btn btn-outline-secondary btn-sm" onClick={() => setConfirmDelete(false)} disabled={busy}>
                Cancel
              </button>
              <button className="btn btn-danger btn-sm" onClick={handleDelete} disabled={busy}>
                {busy ? <><span className="spinner-border spinner-border-sm me-1" />Deleting…</> : 'Yes, delete'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CommunityLinks — add form (members) + list (anyone who can view)
// ---------------------------------------------------------------------------
export default function CommunityLinks({ communityId, username, isMember }: Props) {
  const queryClient = useQueryClient();

  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState('');
  const [label, setLabel] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const { data: links, isLoading, isError } = useQuery<CommunityLink[]>({
    queryKey: ['community-links', communityId],
    queryFn: () => getCommunityLinks(communityId),
  });

  function refresh() {
    queryClient.invalidateQueries({ queryKey: ['community-links', communityId] });
  }

  function close() {
    setOpen(false);
    setReference('');
    setLabel('');
    setError('');
  }

  async function handleAdd() {
    if (!reference.trim()) return;
    setIsSaving(true);
    setError('');
    try {
      await postCommunityLink(communityId, reference.trim(), label.trim());
      close();
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save link');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="card border-0 shadow-sm mb-4">
      <div className="card-header bg-white border-bottom py-2 d-flex justify-content-between align-items-center">
        <h6 className="fw-semibold mb-0">
          🔗 Discover links {links && <span className="badge bg-secondary rounded-pill ms-1">{links.length}</span>}
        </h6>
        {isMember && !open && (
          <button className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>+ Add link</button>
        )}
      </div>
      <div className="card-body py-2">

        {/* ---------------- Add form (members only) ---------------- */}
        {isMember && open && (
          <div className="card border-0 bg-light mb-3">
            <div className="card-body py-2">
              <div className="row g-2 mb-2">
                <div className="col-12 col-md-6">
                  <label className="form-label small fw-medium mb-1">Reference *</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="OpenText reference…"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    disabled={isSaving}
                    autoFocus
                  />
                </div>
                <div className="col-12 col-md-6">
                  <label className="form-label small fw-medium mb-1">Label</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    placeholder="Optional description…"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    disabled={isSaving}
                  />
                </div>
              </div>

              {reference.trim() && (
                <small className="text-muted d-block mb-2 text-truncate">
                  Preview: {buildUrl(reference.trim())}
                </small>
              )}

              {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}

              <div className="d-flex justify-content-between align-items-center">
                <small className="text-muted">Saving as <strong>{username}</strong></small>
                <div className="d-flex gap-2">
                  <button className="btn btn-outline-secondary btn-sm" onClick={close} disabled={isSaving}>
                    Cancel
                  </button>
                  <button
                    className="btn btn-primary btn-sm px-4"
                    onClick={handleAdd}
                    disabled={!reference.trim() || isSaving}
                  >
                    {isSaving ? <><span className="spinner-border spinner-border-sm me-1" />Saving…</> : 'Add link'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ---------------- List ---------------- */}
        {isLoading && (
          <div className="text-center text-muted py-3">
            <span className="spinner-border spinner-border-sm me-2" />Loading links…
          </div>
        )}
        {isError && (
          <div className="alert alert-warning py-2 small mb-0">Could not load links. Please try refreshing.</div>
        )}
        {links && links.length === 0 && (
          <p className="text-muted small mb-0">No links yet for this community.</p>
        )}
        {links?.map((link) => (
          <LinkCard key={link.linkId} link={link} currentUsername={username} onChanged={refresh} />
        ))}
      </div>
    </div>
  );
}