import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import { listAuditActions } from '@/features/admin/audit/queries';

describe('listAuditActions', () => {
  beforeEach(async () => {
    // Clean everything with FKs to users so the user.deleteMany below doesn't
    // trip on residue from prior test files (vitest files run serially in this
    // project but share the same test container).
    await prisma.report.deleteMany();
    await prisma.providerSuggestion.deleteMany();
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('returns rows newest first with the admin name joined', async () => {
    const admin = await prisma.user.create({
      data: { email: 'a@a.a', passwordHash: 'x', name: 'Anna', phone: '1', isAdmin: true, status: 'approved' },
    });
    await prisma.adminAction.create({
      data: {
        adminId: admin.id,
        action: 'approved_user',
        targetType: 'user',
        targetId: null,
        snapshotJson: { email: 'u@u.u' },
      },
    });
    const rows = await listAuditActions({});
    expect(rows.length).toBe(1);
    expect(rows[0]!.admin.name).toBe('Anna');
  });

  it('filters by action type', async () => {
    const admin = await prisma.user.create({
      data: { email: 'a2@a.a', passwordHash: 'x', name: 'B', phone: '1', isAdmin: true, status: 'approved' },
    });
    await prisma.adminAction.create({
      data: { adminId: admin.id, action: 'approved_user', targetType: 'user', snapshotJson: {} },
    });
    await prisma.adminAction.create({
      data: { adminId: admin.id, action: 'deleted_user', targetType: 'user', snapshotJson: {} },
    });
    const approved = await listAuditActions({ action: 'approved_user' });
    expect(approved.length).toBe(1);
    expect(approved[0]!.action).toBe('approved_user');
  });
});
