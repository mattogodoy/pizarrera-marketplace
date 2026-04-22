import { prisma } from '@/lib/db';

export async function listExternalServices() {
  return prisma.listing.findMany({
    where: { source: 'external' },
    orderBy: [{ state: 'asc' }, { createdAt: 'desc' }],
    include: { images: { orderBy: { sortOrder: 'asc' } } },
  });
}

export async function getExternalServiceById(id: string) {
  return prisma.listing.findUnique({
    where: { id },
    include: { images: { orderBy: { sortOrder: 'asc' } } },
  });
}
