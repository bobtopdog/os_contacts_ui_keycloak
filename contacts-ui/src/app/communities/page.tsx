'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getAllCommunities } from '@/libs/communityPagesApi';
import { createCommunity } from '@/libs/communitiesApi';
import MultilineText from '@/components/MultilineText';
import {
  COMMUNITY_CLASSIFICATIONS, DEFAULT_CLASSIFICATION, classificationLabel, isClosedClassification,
} from '@/libs/communityConfig';
import type { CommunityCardData } from '@/types/communityPages';

function CommunityCard({ c }: { c: CommunityCardData }) {
  const closed = isClosedClassification(c.classification);
  return (
    <div className="col">
      <Link href={`/communities/${c.communityId}`} className="text-decoration-none text-body">
        <div className={`card h-100 border-0 shadow-sm ${c.isCreator ? 'border-start border-success border-4' : ''}`}>
          <div className="card-body">
            <div className="d-flex justify-content-between align-items-start gap-2">
              <h6 className="fw-semibold mb-1">🏘️ {c.name}</h6>
              <div className="d-flex gap-1 flex-shrink-0">
                {closed && <span className="badge bg-dark rounded-pill">🔒 {classificationLabel(c.classification)}</span>}
                {c.isCreator && <span className="badge bg-success rounded-pill">yours</span>}
                {!c.isCreator && c.isMember && <span className="badge bg-primary rounded-pill">member</span>}
              </div>
            </div>
            {c.restricted ? (
              // Closed and not a member: the title is all there is to show
              <small className="text-muted">Closed community. Open it to request membership.</small>
            ) : (
              <>
                {c.description && <p className="text-muted small mb-2"><MultilineText text={c.description} /></p>}
                <small className="text-muted">
                  👥 {c.memberCount} member{c.memberCount !== 1 ? 's' : ''} &middot; created by {c.createdBy}
                </small>
              </>
            )}
          </div>
        </div>
      </Link>
    </div>
  );
}

export default function CommunitiesPage() {
  const { data: session, status } = useSession();
  const queryClient = useQueryClient();
  const username = session?.user?.username ?? '';
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [classification, setClassification] = useState<string>(DEFAULT_CLASSIFICATION);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { data: communities, isLoading, isError } = useQuery<CommunityCardData[]>({
    queryKey: ['communities-all', username],
    queryFn: () => getAllCommunities(username),
    enabled: !!username,
  });

  async function handleCreate() {
    setBusy(true); setError('');
    try {
      // POST /api/communities now also creates the linked email group
      await createCommunity({ name: name.trim(), description: description.trim(), username, classification });
      setName(''); setDescription(''); setClassification(DEFAULT_CLASSIFICATION); setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['communities-all', username] });
      queryClient.invalidateQueries({ queryKey: ['communities', username] });
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to create'); }
    finally { setBusy(false); }
  }

  const mine = communities?.filter((c) => c.isCreator) ?? [];
  const others = communities?.filter((c) => !c.isCreator) ?? [];

  return (
    <>
      <Link href="/" className="back-link text-primary d-inline-flex align-items-center gap-1 mb-4">← Back to home</Link>

      <div className="d-flex justify-content-between align-items-end mb-4 flex-wrap gap-2">
        <div>
          <h1 className="h3 fw-bold mb-1">🏘️ Communities</h1>
          <p className="text-muted mb-0">Group contacts and meetings by team, project or topic.</p>
        </div>
        {status === 'authenticated' && !open && (
          <button className="btn btn-primary" onClick={() => setOpen(true)}>+ New community</button>
        )}
      </div>

      {open && (
        <div className="card border-0 shadow-sm mb-4">
          <div className="card-body">
            <h6 className="fw-semibold mb-2">New community</h6>
            <p className="text-muted small">An email group with the same name is created automatically — add its members from the community page.</p>
            <input className="form-control mb-2" placeholder="Community name *" value={name} onChange={(e) => setName(e.target.value)} disabled={busy} autoFocus />
            <textarea className="form-control mb-2" rows={3} placeholder="Description (optional)" value={description} onChange={(e) => setDescription(e.target.value)} disabled={busy} />
            <label className="form-label small mb-1" htmlFor="new-community-classification">Classification</label>
            <select
              id="new-community-classification" className="form-select mb-1"
              value={classification} onChange={(e) => setClassification(e.target.value)} disabled={busy}
            >
              {COMMUNITY_CLASSIFICATIONS.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
            </select>
            <div className="form-text mb-2">Closed: people who aren&apos;t members see the title only and must ask to join.</div>
            {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}
            <div className="d-flex justify-content-end gap-2">
              <button className="btn btn-outline-secondary btn-sm" onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={handleCreate} disabled={!name.trim() || busy}>{busy ? 'Creating…' : 'Create'}</button>
            </div>
          </div>
        </div>
      )}

      {isLoading && <div className="text-center text-muted py-5"><span className="spinner-border" /></div>}
      {isError && <div className="alert alert-warning">Could not load communities.</div>}

      {communities && communities.length === 0 && (
        <div className="text-center text-muted py-5">
          <div style={{ fontSize: '3rem' }}>🏘️</div>
          <p className="mt-2">No communities yet — create the first one above.</p>
        </div>
      )}

      {mine.length > 0 && (
        <>
          <h5 className="fw-semibold mb-3">My communities</h5>
          <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-3 mb-5">
            {mine.map((c) => <CommunityCard key={c.communityId} c={c} />)}
          </div>
        </>
      )}

      {others.length > 0 && (
        <>
          <h5 className="fw-semibold mb-3">All communities</h5>
          <div className="row row-cols-1 row-cols-md-2 row-cols-lg-3 g-3">
            {others.map((c) => <CommunityCard key={c.communityId} c={c} />)}
          </div>
        </>
      )}
    </>
  );
}
