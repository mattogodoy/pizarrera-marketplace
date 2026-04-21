import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/db';
import { type SignupInput } from './schema';
import type { User, UserStatus } from '@prisma/client';

export async function createPendingUser(input: SignupInput): Promise<User> {
  const passwordHash = await bcrypt.hash(input.password, 12);
  return prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      phone: input.phone,
      address: input.address?.trim() || null,
      status: 'pending',
    },
  });
}

export type VerifyResult =
  | { kind: 'ok'; user: User }
  | { kind: 'invalid' }
  | { kind: 'status'; status: UserStatus };

export async function verifyCredentials(email: string, password: string): Promise<VerifyResult> {
  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!user) return { kind: 'invalid' };
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return { kind: 'invalid' };
  if (user.status !== 'approved') return { kind: 'status', status: user.status };
  return { kind: 'ok', user };
}
