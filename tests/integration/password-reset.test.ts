import { describe, it, expect, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import {
  requestPasswordReset,
  consumePasswordReset,
} from '@/features/auth/password-reset-service';

async function makeApproved(email = `u+${Math.random()}@a.a`) {
  return prisma.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash('oldpass-xx', 10),
      name: 'U',
      phone: '1',
      status: 'approved',
    },
  });
}

describe('password reset service', () => {
  beforeEach(async () => {
    // Clear adminAction before users — it has a FK to users, and vitest's
    // size-descending sequencer can order this file after one that leaves
    // admin_actions rows behind, which would otherwise fail user.deleteMany().
    await prisma.passwordResetToken.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('requestPasswordReset issues a token for an existing approved user', async () => {
    const u = await makeApproved();
    const r = await requestPasswordReset(u.email);
    expect(r.issued).toBe(true);
    expect(r.token).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await prisma.passwordResetToken.count({ where: { userId: u.id } })).toBe(1);
  });

  it('requestPasswordReset returns issued=false for unknown email without writing a row', async () => {
    const r = await requestPasswordReset('nobody@example.com');
    expect(r.issued).toBe(false);
    expect(r.token).toBeUndefined();
    expect(await prisma.passwordResetToken.count()).toBe(0);
  });

  it('requestPasswordReset returns issued=false for non-approved status', async () => {
    await prisma.user.create({
      data: { email: 'p@p.p', passwordHash: 'x', name: 'P', phone: '1', status: 'pending' },
    });
    const r = await requestPasswordReset('p@p.p');
    expect(r.issued).toBe(false);
    expect(await prisma.passwordResetToken.count()).toBe(0);
  });

  it('consumePasswordReset updates the password hash and marks the token used', async () => {
    const u = await makeApproved();
    const { token } = await requestPasswordReset(u.email);
    expect(token).toBeDefined();
    const r = await consumePasswordReset({ token: token!, newPassword: 'brandnew-pass' });
    expect(r.ok).toBe(true);

    const reread = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await bcrypt.compare('brandnew-pass', reread.passwordHash)).toBe(true);

    const row = await prisma.passwordResetToken.findFirstOrThrow({ where: { userId: u.id } });
    expect(row.consumedAt).not.toBeNull();
  });

  it('consumePasswordReset rejects a token used twice', async () => {
    const u = await makeApproved();
    const { token } = await requestPasswordReset(u.email);
    const first = await consumePasswordReset({ token: token!, newPassword: 'brandnew-pass' });
    expect(first.ok).toBe(true);
    const second = await consumePasswordReset({ token: token!, newPassword: 'another-pass' });
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.code).toBe('invalid_token');
  });

  it('consumePasswordReset rejects an expired token', async () => {
    const u = await makeApproved();
    const { token } = await requestPasswordReset(u.email);
    await prisma.passwordResetToken.updateMany({
      where: { userId: u.id },
      data: { expiresAt: new Date(Date.now() - 10_000) },
    });
    const r = await consumePasswordReset({ token: token!, newPassword: 'brandnew-pass' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('invalid_token');
  });

  it('consumePasswordReset rejects a garbage token', async () => {
    const r = await consumePasswordReset({ token: 'garbage', newPassword: 'brandnew-pass' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('invalid_token');
  });
});
