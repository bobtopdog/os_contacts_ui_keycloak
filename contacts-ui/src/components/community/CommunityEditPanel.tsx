'use client';

import { useState } from 'react';
import { updateCommunity, hideCommunity } from '@/libs/communityPagesApi';
import { COMMUNITY_CLASSIFICATIONS, isClosedClassification } from '@/libs/communityConfig';
import type { CommunityDetail } from '@/types/communityPages';

interface Props {
  community: CommunityDetail;
  onSaved: () => void;      // refresh the page data
  onCancel: () => void;
  onHidden: () => void;     // community removed: leave the page
}

/** Owner-only editing of title, description and classification, plus "remove". */
export default function CommunityEditPanel({ community, onSaved, onCancel, onHidden }: Props) {
  const [name, setName] = useState(community.name);
  const [description, setDescription] = useState(community.description);
  const [classification, setClassification] = useState(community.classification);
  const [confirmHide, setConfirmHide] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true); setError('');
    try {
      await updateCommunity(community.communityId, {
        name: name.trim(), description: description.trim(), classification,
      });
      onSaved();
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to save'); }
    finally { setBusy(false); }
  }

  async function hide() {
    setBusy(true); setError('');
    try {
      await hideCommunity(community.communityId);
      onHidden();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove');
      setBusy(false); setConfirmHide(false);
    }
  }

  const openingUp = isClosedClassification(community.classification) && !isClosedClassification(classification);

  return (
    <div className="card border-0 shadow-sm mb-4">
      <div className="card-header bg-white border-bottom py-2">
        <h6 className="fw-semibold mb-0">✏️ Edit community</h6>
      </div>
      <div className="card-body">
        {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}

        <label className="form-label small mb-1" htmlFor="community-edit-name">Title</label>
        <input
          id="community-edit-name" className="form-control mb-2" maxLength={255}
          value={name} onChange={(e) => setName(e.target.value)} disabled={busy}
        />

        <label className="form-label small mb-1" htmlFor="community-edit-description">Description</label>
        <textarea
          id="community-edit-description" className="form-control mb-2" rows={4}
          value={description} onChange={(e) => setDescription(e.target.value)} disabled={busy}
        />

        <label className="form-label small mb-1" htmlFor="community-edit-classification">Classification</label>
        <select
          id="community-edit-classification" className="form-select mb-1"
          value={classification} onChange={(e) => setClassification(e.target.value)} disabled={busy}
        >
          {COMMUNITY_CLASSIFICATIONS.map((c) => (
            <option key={c.code} value={c.code}>{c.label}</option>
          ))}
        </select>
        <div className="form-text mb-3">
          Closed: people who aren&apos;t members see the title only and must ask to join.
        </div>
        {openingUp && (
          <div className="alert alert-warning py-2 small">
            Changing to Open makes this community&apos;s content visible to everyone.
          </div>
        )}

        <div className="d-flex justify-content-end gap-2">
          <button className="btn btn-outline-secondary btn-sm" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="btn btn-primary btn-sm" onClick={save} disabled={!name.trim() || busy}>
            {busy && !confirmHide ? 'Saving…' : 'Save changes'}
          </button>
        </div>

        <hr />

        {!confirmHide ? (
          <div className="d-flex justify-content-between align-items-center gap-3 flex-wrap">
            <small className="text-muted">No longer needed? Removing hides the community from everyone.</small>
            <button className="btn btn-outline-danger btn-sm" onClick={() => setConfirmHide(true)} disabled={busy}>
              Remove community
            </button>
          </div>
        ) : (
          <div className="alert alert-danger mb-0">
            <p className="fw-medium mb-1">Remove &ldquo;{community.name}&rdquo;?</p>
            <p className="small mb-2">
              It will disappear for everyone, including you. Nothing is deleted, but only a
              database administrator can bring it back.
            </p>
            <div className="d-flex justify-content-end gap-2">
              <button className="btn btn-outline-secondary btn-sm" onClick={() => setConfirmHide(false)} disabled={busy}>Cancel</button>
              <button className="btn btn-danger btn-sm" onClick={hide} disabled={busy}>
                {busy ? 'Removing…' : 'Yes, remove it'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
