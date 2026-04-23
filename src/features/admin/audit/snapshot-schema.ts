import { z } from 'zod';

// Audit snapshotJson is a write-only-from-the-service-layer blob. Many
// services write disjoint shapes (banned_user writes { ownerEmail, ownerName,
// listingTitle } or { listingTitle, note } for external listings; edited_listing
// writes { before, after }, etc.). Rather than enumerate every variant we keep
// a loose read schema that picks up the fields the audit UI wants to surface,
// and falls back to undefined when the blob doesn't match.
export const auditSnapshotReadSchema = z.object({
  ownerName: z.string().optional(),
  ownerEmail: z.string().optional(),
  listingTitle: z.string().optional(),
  note: z.string().optional(),
}).passthrough();

export type AuditSnapshotRead = z.infer<typeof auditSnapshotReadSchema>;

export function parseAuditSnapshot(value: unknown): AuditSnapshotRead {
  const r = auditSnapshotReadSchema.safeParse(value);
  return r.success ? r.data : {};
}
