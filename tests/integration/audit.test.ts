import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import { withAudit } from '@/lib/audit';

describe('withAudit', () => {
  beforeEach(async () => {
    // Clear every table with a FK to users so user.deleteMany() doesn't trip
    // on residue from neighbouring integration files (they share the same
    // testcontainers Postgres).
    await prisma.report.deleteMany();
    await prisma.providerSuggestion.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('writes an AdminAction row in the same transaction as the callback', async () => {
    const admin = await prisma.user.create({
      data: { email: 'a@a.a', passwordHash: 'x', name: 'A', phone: '1', isAdmin: true, status: 'approved' },
    });
    const target = await prisma.user.create({
      data: { email: 't@t.t', passwordHash: 'x', name: 'T', phone: '1', status: 'pending' },
    });

    const returned = await withAudit(
      { adminId: admin.id, action: 'approved_user', targetType: 'user', targetId: target.id },
      async (tx) => {
        const before = await tx.user.findUniqueOrThrow({ where: { id: target.id } });
        const updated = await tx.user.update({ where: { id: target.id }, data: { status: 'approved' } });
        return { result: updated, snapshot: { email: before.email, name: before.name } };
      },
    );
    expect(returned.status).toBe('approved');

    const actions = await prisma.adminAction.findMany();
    expect(actions).toHaveLength(1);
    expect(actions[0]!.action).toBe('approved_user');
    expect(actions[0]!.snapshotJson).toEqual({ email: 't@t.t', name: 'T' });
  });

  it('rolls back both when the callback throws', async () => {
    const admin = await prisma.user.create({
      data: { email: 'b@b.b', passwordHash: 'x', name: 'B', phone: '1', isAdmin: true, status: 'approved' },
    });
    const target = await prisma.user.create({
      data: { email: 'u@u.u', passwordHash: 'x', name: 'U', phone: '1', status: 'pending' },
    });

    await expect(
      withAudit(
        { adminId: admin.id, action: 'approved_user', targetType: 'user', targetId: target.id },
        async () => { throw new Error('boom'); },
      ),
    ).rejects.toThrow('boom');

    expect(await prisma.adminAction.count()).toBe(0);
    const t = await prisma.user.findUniqueOrThrow({ where: { id: target.id } });
    expect(t.status).toBe('pending');
  });
});
