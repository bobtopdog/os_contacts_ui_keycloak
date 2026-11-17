// Community classifications. Safe to import from client and server code.
//
// The CODE is what's stored in the database; the LABEL is what users see.
// Rename labels freely. To add or remove a code, also update the CHECK
// constraint in scripts/migrate-community-enhancements.js and re-run it.

export const COMMUNITY_CLASSIFICATIONS = [
  { code: 'open', label: 'Open' },
  { code: 'closed_1', label: 'Closed 1' },
  { code: 'closed_2', label: 'Closed 2' },
  { code: 'closed_3', label: 'Closed 3' },
] as const;

export type CommunityClassification = (typeof COMMUNITY_CLASSIFICATIONS)[number]['code'];

export const DEFAULT_CLASSIFICATION: CommunityClassification = 'open';

export function isValidClassification(value: unknown): value is CommunityClassification {
  return COMMUNITY_CLASSIFICATIONS.some((c) => c.code === value);
}

/** Closed = only members can see anything beyond the title. */
export function isClosedClassification(value: string): boolean {
  return value !== 'open';
}

export function classificationLabel(value: string): string {
  return COMMUNITY_CLASSIFICATIONS.find((c) => c.code === value)?.label ?? value;
}
