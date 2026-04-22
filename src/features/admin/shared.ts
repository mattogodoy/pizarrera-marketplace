import { auth } from '@/lib/auth';

// The auth.ts session callback zeroes session.user.id for users whose row is
// missing, not approved, or not is_admin. So a truthy id + isAdmin=true means
// "currently approved admin".
export async function requireAdminId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id || !session.user.isAdmin) throw new Error('forbidden');
  return session.user.id;
}
