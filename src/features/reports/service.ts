import { prisma } from '@/lib/db';
import type { ReportInput } from './schema';

export async function createReport(args: { reporterId: string | null; input: ReportInput }) {
  return prisma.report.create({
    data: {
      listingId: args.input.listingId,
      reporterId: args.reporterId,
      reason: args.input.reason,
      notes: args.input.notes ?? null,
    },
  });
}
