import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const name = process.env.BOOTSTRAP_ADMIN_NAME ?? 'Admin';
  const phone = process.env.BOOTSTRAP_ADMIN_PHONE ?? '000000000';

  if (!email || !password) {
    console.error('Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD');
    process.exit(1);
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(
      `Admin ${email} already exists (status=${existing.status}, isAdmin=${existing.isAdmin}, isMainAdmin=${existing.isMainAdmin}).`,
    );
    return;
  }

  // If no main admin exists yet, the bootstrap admin becomes it. Otherwise
  // we just create a regular admin — main-admin status is a scarce resource.
  const currentMain = await prisma.user.findFirst({ where: { isMainAdmin: true } });
  const shouldBeMain = currentMain === null;

  await prisma.user.create({
    data: {
      email: email.toLowerCase().trim(),
      passwordHash: await bcrypt.hash(password, 12),
      name,
      phone,
      isAdmin: true,
      isMainAdmin: shouldBeMain,
      status: 'approved',
      approvedAt: new Date(),
    },
  });
  console.log(
    shouldBeMain
      ? `Seeded main admin: ${email}`
      : `Seeded admin (not main — main already exists): ${email}`,
  );
}

main().finally(() => prisma.$disconnect());
