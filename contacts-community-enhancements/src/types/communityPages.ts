export interface CommunityCardData {
  communityId: string;
  name: string;
  description: string;         // '' when restricted
  createdBy: string;           // '' when restricted
  createdAt: string;
  memberCount: number;         // 0 when restricted
  isCreator: boolean;
  isMember: boolean;
  classification: string;      // code from libs/communityConfig.ts
  /** Closed community and the viewer isn't a member: only the title is available. */
  restricted: boolean;
}

export type JoinRequestStatus = 'pending' | 'approved' | 'declined';

export interface CommunityDetail extends CommunityCardData {
  groupId: string | null;      // the linked email group (null when restricted)
  groupName: string | null;
  /** The viewer's latest membership request, if they have made one. */
  myRequestStatus: JoinRequestStatus | null;
  /** Requests waiting for a decision. Only counted for the owner; 0 for everyone else. */
  pendingRequestCount: number;
}

export interface CommunityJoinRequest {
  requestId: string;
  communityId: string;
  username: string;
  status: JoinRequestStatus;
  createdAt: string;
}

export interface CommunityDocument {
  documentId: string;
  communityId: string;
  username: string;
  filename: string;
  mimeType: string;
  fileSize: number;
  category: string;
  createdAt: string;
}

export interface CommunityLink {
  linkId: string;
  communityId: string;
  username: string;
  reference: string;
  label: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityPoc {
  pocId: string;
  communityId: string;
  username: string;
  createdAt: string;
}

export interface CommunityNote {
  noteId: string;
  communityId: string;
  username: string;
  comment: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityHeadline {
  headlineId: string;
  communityId: string;
  username: string;
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface CommunityMeeting {
  meetingId: string;
  contactId: string;
  meetingDate: string;   // YYYY-MM-DD
  title: string;
  username: string;
}
