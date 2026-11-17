'use client';

import { useState } from 'react';
import { requestToJoinCommunity } from '@/libs/communityPagesApi';
import type { JoinRequestStatus } from '@/types/communityPages';

interface Props {
  communityId: string;
  /** The viewer's latest request for this community, from CommunityDetail.myRequestStatus */
  status: JoinRequestStatus | null;
  onRequested?: () => void;
}

/** "Request membership" for people who aren't members of a closed community. */
export default function CommunityJoinButton({ communityId, status, onRequested }: Props) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function request() {
    setBusy(true); setError('');
    try {
      await requestToJoinCommunity(communityId);
      setSent(true);
      onRequested?.();
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to send request'); }
    finally { setBusy(false); }
  }

  if (sent || status === 'pending') {
    return (
      <div className="alert alert-info mb-0" role="status">
        ⏳ Your request to join has been sent. The owner will approve or decline it.
      </div>
    );
  }

  return (
    <>
      {status === 'declined' && (
        <p className="text-muted small mb-2">Your previous request was declined. You can ask again.</p>
      )}
      {error && <div className="alert alert-danger py-1 small mb-2">{error}</div>}
      <button className="btn btn-primary" onClick={request} disabled={busy}>
        {busy ? 'Sending…' : 'Request membership'}
      </button>
    </>
  );
}
