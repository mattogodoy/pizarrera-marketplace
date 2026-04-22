import { prisma } from '@/lib/db';

export async function listReports() {
  return prisma.report.findMany({
    orderBy: [{ resolvedAt: { sort: 'asc', nulls: 'first' } }, { createdAt: 'desc' }],
    include: {
      listing: { select: { id: true, title: true, state: true } },
      reporter: { select: { id: true, name: true } },
    },
  });
}

export async function getReportById(id: string) {
  return prisma.report.findUnique({
    where: { id },
    include: {
      listing: { select: { id: true, title: true, state: true, source: true, ownerId: true } },
      reporter: { select: { id: true, name: true, email: true } },
    },
  });
}
