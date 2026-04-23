import { prisma } from '@/lib/db';
import type { UserStatus } from '@prisma/client';

export function listUsers(opts: { status?: UserStatus } = {}) {
  return prisma.user.findMany({
    where: opts.status ? { status: opts.status } : undefined,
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
