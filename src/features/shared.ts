import { auth } from '@/lib/auth';

// Two sibling guards used by every server action in the project.
// `auth.ts`'s session callback zeroes `session.user.id` for users whose row
// is missing or not approved (or, for admins, not still marked admin). So a
// truthy id means "currently approved". Both throw on failure; callers that
// want to map it to a structured { ok: false } use `.catch(() => null)`.

export async function requireSessionUserId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) throw new Error('unauthorized');
  return session.user.id;
}

export async function requireAdminId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id || !session.user.isAdmin) throw new Error('forbidden');
  return session.user.id;
}
