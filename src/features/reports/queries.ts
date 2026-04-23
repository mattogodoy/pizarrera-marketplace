import { prisma } from '@/lib/db';

// Returns true when the given user already has an unresolved report on the
// listing. Used to enforce one-report-per-user-per-listing at the action
// layer and to pre-check on the detail / report pages.
export async function hasUnresolvedReport(args: {
  reporterId: string;
  listingId: string;
}): Promise<boolean> {
  const existing = await prisma.report.findFirst({
    where: {
      reporterId: args.reporterId,
      listingId: args.listingId,
      resolvedAt: null,
    },
    select: { id: true },
  });
  return existing !== null;
}
