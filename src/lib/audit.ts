import { prisma } from './db';
import type { Prisma, AdminActionType, AdminActionTarget } from '@prisma/client';

type Entry = {
  adminId: string;
  action: AdminActionType;
  targetType: AdminActionTarget;
  targetId: string | null;
  notes?: string | null;
};

export type AuditReturn<T> = {
  result: T;
  snapshot: Prisma.InputJsonValue;
  notes?: string | null;
};

export async function withAudit<T>(
  entry: Entry,
  fn: (tx: Prisma.TransactionClient) => Promise<AuditReturn<T>>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    const out = await fn(tx);
    await tx.adminAction.create({
      data: {
        adminId: entry.adminId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        snapshotJson: out.snapshot,
        notes: out.notes ?? entry.notes ?? null,
      },
    });
    return out.result;
  });
}
