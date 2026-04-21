import NextAuth, { type DefaultSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { prisma } from './db';
import { env } from './env';
import { verifyCredentials } from '@/features/auth/service';
import { loginSchema } from '@/features/auth/schema';

declare module 'next-auth' {
  interface User { isAdmin?: boolean; locale?: string }
  interface Session extends DefaultSession {
    user: DefaultSession['user'] & { id: string; isAdmin: boolean; locale: string };
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  secret: env.NEXTAUTH_SECRET,
  session: { strategy: 'database', maxAge: 30 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const result = await verifyCredentials(parsed.data.email, parsed.data.password);
        if (result.kind !== 'ok') {
          // Encode status in the error so the client can show a specific message.
          if (result.kind === 'status') throw new Error(`STATUS:${result.status}`);
          throw new Error('STATUS:invalid');
        }
        return {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          isAdmin: result.user.isAdmin,
          locale: result.user.locale,
        };
      },
    }),
  ],
  callbacks: {
    async session({ session, user }) {
      session.user.id = user.id;
      session.user.isAdmin = Boolean((user as { isAdmin?: boolean }).isAdmin);
      session.user.locale = (user as { locale?: string }).locale ?? 'es';
      return session;
    },
  },
});
