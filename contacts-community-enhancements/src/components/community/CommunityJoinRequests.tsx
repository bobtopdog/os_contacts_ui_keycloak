'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getCommunityJoinRequests, decideCommunityJoinRequest } from '@/libs/communityPagesApi';
import type { CommunityJoinRequest } from '@/types/communityPages';

interface Props { communityId: string; onChanged?: () => void; }

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Owner only: people who have asked to join, with Approve / Decline. Renders nothing when there are none. */
export default function CommunityJoinRequests({ communityId, onChanged }: Props) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const { data: requests } = useQuery<CommunityJoinRequest[]>({
    queryKey: ['community-join-requests', communityId],
    queryFn: () => getCommunityJoinRequests(communityId),
  });

  async function decide(requestId: string, approve: boolean) {
    setBusyId(requestId); setError('');
    try {
      await decideCommunityJoinRequest(requestId, approve);
      queryClient.invalidateQueries({ queryKey: ['community-join-requests', communityId] });
      queryClient.invalidateQueries({ queryKey: ['community-members', communityId] });
      onChanged?.();
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed'); }
    finally { setBusyId(null); }
  }

  if (!requests || requests.length === 0) return null;

  return (
    <div className="card border-0 shadow-sm mb-4 border-start border-warning border-4">
      <div className="card-header bg-white border-bottom py-2">
        <h6 className="fw-semibold mb-0">
          🙋 Membership requests <span className="badge bg-warning text-dark rounded-pill ms-1">{requests.length}</span>
        </h6>
      </div>
      <div className="card-body py-2">
        {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}
        {requests.map((r) => (
          <div key={r.requestId} className="d-flex justify-content-between align-items-center gap-2 py-1 border-bottom small">
            <span>👤 <strong>{r.username}</strong> <span className="text-muted">&middot; {formatDate(r.createdAt)}</span></span>
            <span className="d-flex gap-1 flex-shrink-0">
              <button className="btn btn-success btn-sm py-0" onClick={() => decide(r.requestId, true)} disabled={busyId !== null}>Approve</button>
              <button className="btn btn-outline-secondary btn-sm py-0" onClick={() => decide(r.requestId, false)} disabled={busyId !== null}>Decline</button>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
