import { prisma } from '@/lib/db';
import type { AdminActionType, AdminActionTarget } from '@prisma/client';

type Filters = {
  adminId?: string;
  action?: AdminActionType;
  targetType?: AdminActionTarget;
};

const PAGE_SIZE = 100;

export async function listAuditActions(filters: Filters) {
  return prisma.adminAction.findMany({
    where: {
      adminId: filters.adminId,
      action: filters.action,
      targetType: filters.targetType,
    },
    orderBy: { createdAt: 'desc' },
    include: { admin: { select: { id: true, name: true, email: true } } },
    take: PAGE_SIZE,
  });
}
