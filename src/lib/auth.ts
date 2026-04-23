import NextAuth, { type DefaultSession } from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@auth/prisma-adapter';
import { prisma } from './db';
import { env } from './env';
import { limiters } from './rate-limit';
import { verifyCredentials } from '@/features/auth/service';
import { loginSchema } from '@/features/auth/schema';

declare module 'next-auth' {
  interface User {
    isAdmin?: boolean;
    isMainAdmin?: boolean;
    locale?: string;
  }
  interface Session extends DefaultSession {
    user: DefaultSession['user'] & {
      id: string;
      isAdmin: boolean;
      isMainAdmin: boolean;
      locale: string;
    };
  }
}

type AppJWT = {
  id?: string;
  isAdmin?: boolean;
  isMainAdmin?: boolean;
  locale?: string;
} & Record<string, unknown>;

// Auth.js v5 requires JWT sessions when using the Credentials provider.
// Database sessions don't work with Credentials. To still honour admin-revoke
// semantics, the session callback re-reads the user row on every request and
// returns null if the user is no longer approved — so deleting or rejecting
// someone immediately cuts off their token.
export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  secret: env.NEXTAUTH_SECRET,
  // Self-hosted behind our own reverse-proxy / port mapping — trust the host header.
  trustHost: true,
  session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      async authorize(raw: unknown, request?: Request) {
        // Per-IP + per-email rate limit. Auth.js v5 exposes the Request object
        // as the second authorize argument. We throw STATUS:rate_limited so the
        // LoginForm can map it to the Spanish "demasiados intentos" message.
        const reqHeaders = request?.headers;
        const ip =
          reqHeaders?.get('x-forwarded-for')?.split(',')[0]?.trim() ||
          reqHeaders?.get('x-real-ip') ||
          'unknown';
        const email =
          typeof (raw as { email?: unknown })?.email === 'string'
            ? ((raw as { email: string }).email).toLowerCase().trim()
            : '';

        const ipGate = limiters.login.check(`login:ip:${ip}`);
        if (!ipGate.allowed) throw new Error('STATUS:rate_limited');
        if (email) {
          const emailGate = limiters.login.check(`login:email:${email}`);
          if (!emailGate.allowed) throw new Error('STATUS:rate_limited');
        }

        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const result = await verifyCredentials(parsed.data.email, parsed.data.password);
        if (result.kind !== 'ok') {
          if (result.kind === 'status') throw new Error(`STATUS:${result.status}`);
          throw new Error('STATUS:invalid');
        }
        return {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          isAdmin: result.user.isAdmin,
          isMainAdmin: result.user.isMainAdmin,
          locale: result.user.locale,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      const t = token as AppJWT;
      if (user) {
        t.id = user.id;
        t.isAdmin = Boolean(user.isAdmin);
        t.isMainAdmin = Boolean(user.isMainAdmin);
        t.locale = user.locale ?? 'es';
      }
      return t;
    },
    async session({ session, token }) {
      const t = token as AppJWT;
      if (!t.id) return session;
      // Re-check the user every request so admin revokes land immediately.
      const current = await prisma.user.findUnique({
        where: { id: t.id },
        select: {
          id: true, status: true, isAdmin: true, isMainAdmin: true,
          locale: true, name: true, email: true,
        },
      });
      if (!current || current.status !== 'approved') {
        // Returning a session with no user id makes `session.user` effectively unauthenticated.
        return {
          ...session,
          user: { ...session.user, id: '', isAdmin: false, isMainAdmin: false, locale: 'es' },
        };
      }
      session.user.id = current.id;
      session.user.isAdmin = current.isAdmin;
      session.user.isMainAdmin = current.isMainAdmin;
      session.user.locale = current.locale;
      session.user.name = current.name;
      session.user.email = current.email;
      return session;
    },
  },
});
