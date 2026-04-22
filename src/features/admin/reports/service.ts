import { withAudit } from '@/lib/audit';

type Args = { adminId: string; reportId: string };

export async function hideListingByReport({ adminId, reportId }: Args): Promise<void> {
  await withAudit(
    { adminId, action: 'hid_listing_via_report', targetType: 'report', targetId: reportId },
    async (tx) => {
      const report = await tx.report.findUniqueOrThrow({
        where: { id: reportId },
        include: { listing: { select: { id: true, title: true, ownerId: true } } },
      });
      await tx.listing.update({ where: { id: report.listingId }, data: { state: 'hidden' } });
      await tx.report.update({
        where: { id: reportId },
        data: { resolvedAt: new Date(), resolvedById: adminId },
      });
      return { result: undefined, snapshot: { listingId: report.listingId, listingTitle: report.listing.title, reason: report.reason } };
    },
  );
}

export async function banOwnerByReport({ adminId, reportId }: Args): Promise<void> {
  await withAudit(
    { adminId, action: 'banned_user', targetType: 'report', targetId: reportId },
    async (tx) => {
      const report = await tx.report.findUniqueOrThrow({
        where: { id: reportId },
        include: { listing: { select: { ownerId: true, title: true } } },
      });
      const ownerId = report.listing.ownerId;
      if (ownerId) {
        const anon = `deleted-${crypto.randomUUID()}@local`;
        const before = await tx.user.findUniqueOrThrow({ where: { id: ownerId } });
        await tx.user.update({
          where: { id: ownerId },
          data: { status: 'deleted', email: anon, isAdmin: false },
        });
        await tx.listing.updateMany({ where: { ownerId }, data: { state: 'hidden' } });
        await tx.passwordResetToken.updateMany({
          where: { userId: ownerId, consumedAt: null },
          data: { consumedAt: new Date() },
        });
        await tx.report.update({ where: { id: reportId }, data: { resolvedAt: new Date(), resolvedById: adminId } });
        return { result: undefined, snapshot: { ownerEmail: before.email, ownerName: before.name, listingTitle: report.listing.title } };
      }
      // External listing (no owner) — treat like hide.
      await tx.listing.update({ where: { id: report.listingId }, data: { state: 'hidden' } });
      await tx.report.update({ where: { id: reportId }, data: { resolvedAt: new Date(), resolvedById: adminId } });
      return { result: undefined, snapshot: { listingTitle: report.listing.title, note: 'external listing — no owner to ban' } };
    },
  );
}

export async function dismissReport({ adminId, reportId }: Args): Promise<void> {
  await withAudit(
    { adminId, action: 'dismissed_report', targetType: 'report', targetId: reportId },
    async (tx) => {
      const report = await tx.report.findUniqueOrThrow({ where: { id: reportId } });
      await tx.report.update({ where: { id: reportId }, data: { resolvedAt: new Date(), resolvedById: adminId } });
      return { result: undefined, snapshot: { listingId: report.listingId, reason: report.reason } };
    },
  );
}
