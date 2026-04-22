import { withAudit } from '@/lib/audit';
import type { ProviderSuggestion } from '@prisma/client';

type AcceptArgs = { adminId: string; suggestionId: string };
type RejectArgs = AcceptArgs & { note?: string };

export async function acceptSuggestion({ adminId, suggestionId }: AcceptArgs): Promise<ProviderSuggestion> {
  return withAudit(
    { adminId, action: 'accepted_suggestion', targetType: 'suggestion', targetId: suggestionId },
    async (tx) => {
      const before = await tx.providerSuggestion.findUniqueOrThrow({ where: { id: suggestionId } });
      const result = await tx.providerSuggestion.update({
        where: { id: suggestionId },
        data: { status: 'accepted', reviewedAt: new Date(), reviewedById: adminId },
      });
      return { result, snapshot: { name: before.name, category: before.category, contact: before.contact } };
    },
  );
}

export async function rejectSuggestion({ adminId, suggestionId, note }: RejectArgs): Promise<ProviderSuggestion> {
  return withAudit(
    { adminId, action: 'rejected_suggestion', targetType: 'suggestion', targetId: suggestionId, notes: note ?? null },
    async (tx) => {
      const before = await tx.providerSuggestion.findUniqueOrThrow({ where: { id: suggestionId } });
      const result = await tx.providerSuggestion.update({
        where: { id: suggestionId },
        data: { status: 'rejected', reviewedAt: new Date(), reviewedById: adminId },
      });
      return { result, snapshot: { name: before.name, category: before.category } };
    },
  );
}
