import { prisma } from '@/lib/db';
import { env } from '@/lib/env';
import { sendEmail } from '@/lib/email';
import { newListingEmail } from '@/lib/email-templates';

// Fans out a "new listing" notification to every approved neighbour who's
// opted in (notify_on_new_listing = true). Recipients go on BCC so addresses
// stay private. Owner is excluded from their own announcement.
//
// Fire-and-forget: callers run this without awaiting and `.catch` to swallow
// transport errors so a flaky SMTP doesn't break the publish flow.
export async function notifySubscribersOfNewListing(args: {
  listingId: string;
  listingTitle: string;
  kind: 'product' | 'service';
  ownerId: string | null;
  ownerName: string;
}): Promise<void> {
  const subscribers = await prisma.user.findMany({
    where: {
      status: 'approved',
      notifyOnNewListing: true,
      ...(args.ownerId ? { id: { not: args.ownerId } } : {}),
    },
    select: { email: true },
  });
  if (subscribers.length === 0) return;

  const tpl = newListingEmail({
    listingTitle: args.listingTitle,
    listingUrl: `${env.APP_URL}/listing/${args.listingId}`,
    kindLabel: args.kind === 'product' ? 'producto' : 'servicio',
    ownerName: args.ownerName,
  });

  await sendEmail({
    bcc: subscribers.map((s) => s.email),
    ...tpl,
  });
}
