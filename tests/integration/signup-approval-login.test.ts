import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import bcrypt from 'bcryptjs';
import { signupSchema } from '@/features/auth/schema';
import { createPendingUser, verifyCredentials } from '@/features/auth/service';
import { approveUser } from '@/features/admin/users/service';

describe('signup → approval → login', () => {
  beforeEach(async () => {
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('creates a pending user, rejects login, admin approves, login succeeds', async () => {
    const admin = await prisma.user.create({
      data: { email: 'admin@a.a', passwordHash: await bcrypt.hash('x', 10), name: 'Admin', phone: '0', isAdmin: true, status: 'approved' },
    });

    const parsed = signupSchema.parse({
      name: 'María', email: 'maria@example.es', phone: '600', address: '', password: 'correcthorse',
    });
    const user = await createPendingUser(parsed);
    expect(user.status).toBe('pending');

    const tryPending = await verifyCredentials('maria@example.es', 'correcthorse');
    expect(tryPending.kind).toBe('status');
    if (tryPending.kind === 'status') expect(tryPending.status).toBe('pending');

    await approveUser({ adminId: admin.id, userId: user.id });

    const ok = await verifyCredentials('maria@example.es', 'correcthorse');
    expect(ok.kind).toBe('ok');
  });

  it('wrong password returns invalid', async () => {
    const u = await createPendingUser(signupSchema.parse({
      name: 'X', email: 'x@example.es', phone: '1', address: '', password: 'correcthorse',
    }));
    await prisma.user.update({ where: { id: u.id }, data: { status: 'approved' } });
    const r = await verifyCredentials('x@example.es', 'wrong');
    expect(r.kind).toBe('invalid');
  });
});
