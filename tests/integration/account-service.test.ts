import { describe, it, expect, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { updateProfile, changePassword, selfDeleteUser } from '@/features/account/service';

async function makeUser(password = 'oldpass-xx') {
  return prisma.user.create({
    data: {
      email: `u+${Math.random()}@a.a`,
      passwordHash: await bcrypt.hash(password, 10),
      name: 'U',
      phone: '1',
      address: 'Calle 1',
      status: 'approved',
    },
  });
}

describe('account service', () => {
  beforeEach(async () => {
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.passwordResetToken.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('updateProfile updates name/phone/address and ignores empty address', async () => {
    const u = await makeUser();
    const r = await updateProfile({ userId: u.id, input: { name: 'María', phone: '600', address: '', notifyOnNewListing: true } });
    expect(r.name).toBe('María');
    expect(r.phone).toBe('600');
    expect(r.address).toBeNull();
  });

  it('changePassword rejects a wrong current password', async () => {
    const u = await makeUser();
    const r = await changePassword({
      userId: u.id,
      input: { currentPassword: 'wrong', newPassword: 'brandnew-pass' },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('wrong_password');
  });

  it('changePassword updates the hash on a correct current password', async () => {
    const u = await makeUser('oldpass-xx');
    const r = await changePassword({
      userId: u.id,
      input: { currentPassword: 'oldpass-xx', newPassword: 'brandnew-pass' },
    });
    expect(r.ok).toBe(true);
    const reread = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(await bcrypt.compare('brandnew-pass', reread.passwordHash)).toBe(true);
  });

  it('selfDeleteUser soft-deletes: status, anon email, hides listings', async () => {
    const u = await makeUser();
    await prisma.listing.create({
      data: {
        ownerId: u.id,
        kind: 'product',
        source: 'member',
        title: 'T',
        description: 'Descripción de prueba.',
        category: 'TOOLS',
        priceCents: 1000,
        isFree: false,
        state: 'active',
      },
    });
    await selfDeleteUser({ userId: u.id });
    const reread = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(reread.status).toBe('deleted');
    expect(reread.email.startsWith('deleted-')).toBe(true);
    expect(reread.isAdmin).toBe(false);
    const listings = await prisma.listing.findMany({ where: { ownerId: u.id } });
    expect(listings.every((l) => l.state === 'hidden')).toBe(true);
  });

  it('selfDeleteUser burns outstanding reset tokens', async () => {
    const u = await makeUser();
    await prisma.passwordResetToken.create({
      data: {
        userId: u.id,
        tokenHash: 'hash-1',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await selfDeleteUser({ userId: u.id });
    const row = await prisma.passwordResetToken.findFirstOrThrow({ where: { userId: u.id } });
    expect(row.consumedAt).not.toBeNull();
  });
});
