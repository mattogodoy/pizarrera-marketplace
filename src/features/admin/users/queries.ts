import { prisma } from '@/lib/db';
import type { UserStatus } from '@prisma/client';

export function listUsers(opts: { status?: UserStatus } = {}) {
  // Default view hides deleted accounts — they're soft-deleted placeholders,
  // not actionable. The caller can still ask for them explicitly via
  // status='deleted'.
  const where = opts.status
    ? { status: opts.status }
    : { status: { not: 'deleted' as const } };
  return prisma.user.findMany({
    where,
    orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      status: true,
      isAdmin: true,
      createdAt: true,
      approvedAt: true,
    },
  });
}

export function getUserDetail(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      phone: true,
      address: true,
      status: true,
      isAdmin: true,
      isMainAdmin: true,
      createdAt: true,
      approvedAt: true,
      approvedBy: { select: { id: true, name: true } },
    },
  });
}
