import { prisma } from '@/lib/db';

export async function listSuggestions() {
  return prisma.providerSuggestion.findMany({
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    include: { suggestedBy: { select: { id: true, name: true, email: true } } },
  });
}

export async function getSuggestionById(id: string) {
  return prisma.providerSuggestion.findUnique({
    where: { id },
    include: { suggestedBy: { select: { id: true, name: true, email: true } } },
  });
}
