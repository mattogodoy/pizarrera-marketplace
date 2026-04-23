import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import { approveUser, rejectUser, promoteToAdmin, demoteFromAdmin, deleteUser } from '@/features/admin/users/service';

async function makeAdmin() {
  return prisma.user.create({
    data: { email: `a+${Math.random()}@a.a`, passwordHash: 'x', name: 'Admin', phone: '1', isAdmin: true, isMainAdmin: true, status: 'approved' },
  });
}

async function makePending() {
  return prisma.user.create({
    data: { email: `u+${Math.random()}@u.u`, passwordHash: 'x', name: 'User', phone: '1', status: 'pending' },
  });
}

describe('admin user service', () => {
  beforeEach(async () => {
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('approves and audits', async () => {
    const admin = await makeAdmin();
    const u = await makePending();
    await approveUser({ adminId: admin.id, userId: u.id });
    const reread = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(reread.status).toBe('approved');
    expect(reread.approvedById).toBe(admin.id);
    const a = await prisma.adminAction.findFirstOrThrow();
    expect(a.action).toBe('approved_user');
  });

  it('rejects and audits', async () => {
    const admin = await makeAdmin();
    const u = await makePending();
    await rejectUser({ adminId: admin.id, userId: u.id, note: 'spam' });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).status).toBe('rejected');
    const a = await prisma.adminAction.findFirstOrThrow();
    expect(a.action).toBe('rejected_user');
    expect(a.notes).toBe('spam');
  });

  it('promotes, demotes, soft-deletes', async () => {
    const admin = await makeAdmin();
    const u = await makePending();
    await approveUser({ adminId: admin.id, userId: u.id });
    await promoteToAdmin({ adminId: admin.id, userId: u.id });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).isAdmin).toBe(true);
    await demoteFromAdmin({ adminId: admin.id, userId: u.id });
    expect((await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).isAdmin).toBe(false);
    await deleteUser({ adminId: admin.id, userId: u.id });
    const reread = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(reread.status).toBe('deleted');
    expect(reread.email.startsWith('deleted-')).toBe(true);
  });
});
