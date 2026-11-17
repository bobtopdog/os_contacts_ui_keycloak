'use client';

import { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getCommunityDetail } from '@/libs/communityPagesApi';
import CommunityPoc from '@/components/community/CommunityPoc';
import CommunityHeadlines from '@/components/community/CommunityHeadlines';
import CommunityNotes from '@/components/community/CommunityNotes';
import CommunityCalendar from '@/components/community/CommunityCalendar';
import CommunityMembers from '@/components/community/CommunityMembers';
import CommunityEmailGroup from '@/components/community/CommunityEmailGroup';
import CommunityTaggedContacts from '@/components/community/CommunityTaggedContacts';
import CommunityDocuments from '@/components/community/CommunityDocuments';
import CommunityLinks from '@/components/community/CommunityLinks';
import CommunityEditPanel from '@/components/community/CommunityEditPanel';
import CommunityJoinRequests from '@/components/community/CommunityJoinRequests';
import CommunityJoinButton from '@/components/community/CommunityJoinButton';
import MultilineText from '@/components/MultilineText';
import { classificationLabel, isClosedClassification } from '@/libs/communityConfig';
import type { CommunityDetail } from '@/types/communityPages';

interface Props { params: Promise<{ communityId: string }>; }

/**
 * Community homepage.
 *  - Open community: everyone can view; members contribute; the owner manages.
 *  - Closed community: non-members see the title only and can request membership.
 */
export default function CommunityHomePage({ params }: Props) {
  const { communityId } = use(params);
  const { data: session, status } = useSession();
  const queryClient = useQueryClient();
  const router = useRouter();
  const username = session?.user?.username ?? '';
  const [editing, setEditing] = useState(false);

  const { data: c, isLoading, isError } = useQuery<CommunityDetail>({
    queryKey: ['community-detail', communityId, username],
    queryFn: () => getCommunityDetail(communityId, username),
    enabled: !!username,
  });

  if (status === 'loading' || isLoading) {
    return <div className="text-center text-muted py-5"><span className="spinner-border" /></div>;
  }
  if (isError || !c) {
    return (
      <>
        <Link href="/communities" className="back-link text-primary d-inline-flex align-items-center gap-1 mb-4">← Back to communities</Link>
        <div className="alert alert-warning">Community not found.</div>
      </>
    );
  }

  const refreshDetail = () =>
    queryClient.invalidateQueries({ queryKey: ['community-detail', communityId, username] });
  const closed = isClosedClassification(c.classification);

  // Closed community, not a member: the title and a request button. Nothing else
  // is fetched, and the server refuses the content routes for non-members anyway.
  if (c.restricted) {
    return (
      <>
        <Link href="/communities" className="back-link text-primary d-inline-flex align-items-center gap-1 mb-4">← Back to communities</Link>
        <div className="card border-0 shadow-sm">
          <div className="card-header bg-primary text-white py-4">
            <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap">
              <h1 className="h3 fw-bold mb-0">🏘️ {c.name}</h1>
              <span className="badge bg-dark rounded-pill">🔒 {classificationLabel(c.classification)}</span>
            </div>
          </div>
          <div className="card-body">
            <p className="text-muted">
              This is a closed community. Only members can see its content.
            </p>
            <CommunityJoinButton
              communityId={communityId} status={c.myRequestStatus} onRequested={refreshDetail}
            />
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Link href="/communities" className="back-link text-primary d-inline-flex align-items-center gap-1 mb-4">← Back to communities</Link>

      {/* Header */}
      <div className="card border-0 shadow-sm mb-4">
        <div className="card-header bg-secondary text-white py-4">
          <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap">
            <div>
              <h1 className="h3 fw-bold mb-1">🏘️ {c.name}</h1>
              {c.description && <p className="mb-1 opacity-75"><MultilineText text={c.description} /></p>}
              <small className="opacity-75">Created by {c.createdBy} &middot; {c.memberCount} member{c.memberCount !== 1 ? 's' : ''}</small>
            </div>
            <div className="d-flex gap-1 align-items-center flex-wrap">
              <span className={`badge rounded-pill ${closed ? 'bg-dark' : 'bg-light text-dark'}`}>
                {closed ? '🔒 ' : ''}{classificationLabel(c.classification)}
              </span>
              {c.isCreator && <span className="badge bg-success rounded-pill">owner</span>}
              {!c.isCreator && c.isMember && <span className="badge bg-light text-dark rounded-pill">member</span>}
              {!c.isMember && <span className="badge bg-secondary rounded-pill">viewing</span>}
              {c.isCreator && !editing && (
                <button className="btn btn-light btn-sm ms-1" onClick={() => setEditing(true)}>✏️ Edit</button>
              )}
            </div>
          </div>
        </div>
        {!c.isMember && (
          <div className="card-body py-2">
            <small className="text-muted">You can view this community. Only members can add PoCs, headlines, notes, documents and links; the owner adds members.</small>
          </div>
        )}
      </div>

      {/* Owner only: edit mode (title, description, classification, remove) */}
      {c.isCreator && editing && (
        <CommunityEditPanel
          community={c}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            refreshDetail();
            queryClient.invalidateQueries({ queryKey: ['communities-all', username] });
            queryClient.invalidateQueries({ queryKey: ['communities', username] });
          }}
          onHidden={() => {
            queryClient.invalidateQueries({ queryKey: ['communities-all', username] });
            queryClient.invalidateQueries({ queryKey: ['communities', username] });
            router.push('/communities');
          }}
        />
      )}

      {/* Owner only: people asking to join (shows nothing when there are none) */}
      {c.isCreator && <CommunityJoinRequests communityId={communityId} onChanged={refreshDetail} />}

      <div className="row g-4">
        {/* Main column */}
        <div className="col-12 col-lg-8">
          <ul className="nav nav-tabs" role="tablist">
  <li className="nav-item" role="presentation">
    <a className="nav-link" data-bs-toggle="tab" href="#poc" aria-selected="false" role="tab" >Point of contacts</a>
  </li>
    <li className="nav-item" role="presentation">
    <a className="nav-link active" data-bs-toggle="tab" href="#headline" aria-selected="true" role="tab" >Headline</a>
  </li>
  <li className="nav-item" role="presentation">
    <a className="nav-link" data-bs-toggle="tab" href="#notes" aria-selected="false" role="tab" >Private Notes</a>
  </li>
  <li className="nav-item" role="presentation">
    <a className="nav-link" data-bs-toggle="tab" href="#links" aria-selected="false" role="tab" >Discover Links</a>
  </li>
  <li className="nav-item" role="presentation">
    <a className="nav-link" data-bs-toggle="tab" href="#documents" aria-selected="false" role="tab" >Documents</a>
  </li>
  <li className="nav-item" role="presentation">
    <a className="nav-link" data-bs-toggle="tab" href="#contacts" aria-selected="false" role="tab" >Tagged Contacts</a>
  </li>

  
</ul>
<div id="myTabContent" className="tab-content">
  <div className="tab-pane fade show active" id="poc" role="tabpanel">
    <CommunityPoc communityId={communityId} username={username} isMember={c.isMember} />
  </div>
  <div className="tab-pane fade" id="headline" role="tabpanel">
    <CommunityHeadlines communityId={communityId} username={username} isMember={c.isMember} />
  </div>
  <div className="tab-pane fade" id="notes" role="tabpanel">
    <CommunityNotes communityId={communityId} username={username} isMember={c.isMember} />
  </div>
  <div className="tab-pane fade" id="links" role="tabpanel">
    <CommunityLinks communityId={communityId} username={username} isMember={c.isMember} />
  </div>
  <div className="tab-pane fade" id="documents" role="tabpanel">
    <CommunityDocuments communityId={communityId} username={username} isMember={c.isMember} />
  </div>
  <div className="tab-pane fade" id="contacts" role="tabpanel">
    <CommunityTaggedContacts communityId={communityId} />
  </div>
</div>



        </div>

        {/* Sidebar */}
        <div className="col-12 col-lg-4">
          <CommunityCalendar communityId={communityId} />
          <CommunityMembers
            communityId={communityId} username={username}
            createdBy={c.createdBy} isCreator={c.isCreator}
            onChanged={() => {
              refreshDetail();
              queryClient.invalidateQueries({ queryKey: ['community-join-requests', communityId] });
            }}
          />
          {c.groupId && (
            <CommunityEmailGroup
              groupId={c.groupId} groupName={c.groupName ?? c.name}
              username={username} communityCreator={c.createdBy} isCreator={c.isCreator}
            />
          )}
        </div>
      </div>
    </>
  );
}
