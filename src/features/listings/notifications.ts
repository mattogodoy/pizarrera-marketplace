import { prisma } from '@/lib/db';
import { env } from '@/lib/env';
import { sendEmail } from '@/lib/email';
import { newListingEmail, priceDropEmail } from '@/lib/email-templates';
import { formatPriceEur } from '@/lib/format';
import type { ListingState } from '@prisma/client';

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

export type PriceSnapshot = { priceCents: number | null; isFree: boolean };
export type PriceSnapshotAfter = PriceSnapshot & {
  kind: 'product' | 'service';
  state: ListingState;
};

// A listing's price as a single comparable number. "Gratis" is a real price of
// zero; a product with no price set has nothing to compare against, so it is
// null rather than 0 — we can't tell a neighbour "de Y € a Z €" without both.
export function effectivePriceCents(snap: PriceSnapshot): number | null {
  if (snap.isFree) return 0;
  return snap.priceCents;
}

// Only drops are worth an email. A price going up isn't news a neighbour
// welcomes, and anything that isn't a visible product has no price to announce.
export function shouldNotifyPriceDrop(
  before: PriceSnapshot,
  after: PriceSnapshotAfter,
): boolean {
  if (after.kind !== 'product') return false;
  if (after.state !== 'active') return false;
  const from = effectivePriceCents(before);
  const to = effectivePriceCents(after);
  if (from === null || to === null) return false;
  return to < from;
}

// Read the listing's price *before* an update lands, so the caller can hand it
// back to notifySubscribersOfPriceDrop afterwards for comparison.
export async function readPriceSnapshot(listingId: string): Promise<PriceSnapshot | null> {
  return prisma.listing.findUnique({
    where: { id: listingId },
    select: { priceCents: true, isFree: true },
  });
}

// Fans out a "price dropped" notification to the same audience as the new-listing
// alert: approved neighbours who haven't opted out, minus the owner, on BCC.
//
// Fire-and-forget: callers run this without awaiting and `.catch` to swallow
// transport errors so a flaky SMTP doesn't break the edit flow.
export async function notifySubscribersOfPriceDrop(args: {
  listingId: string;
  before: PriceSnapshot;
}): Promise<void> {
  const after = await prisma.listing.findUnique({
    where: { id: args.listingId },
    select: {
      title: true,
      priceCents: true,
      isFree: true,
      kind: true,
      state: true,
      ownerId: true,
    },
  });
  if (!after) return;
  if (!shouldNotifyPriceDrop(args.before, after)) return;

  const oldPriceCents = effectivePriceCents(args.before);
  const newPriceCents = effectivePriceCents(after);
  // shouldNotifyPriceDrop already rules both nulls out; this narrows the types.
  if (oldPriceCents === null || newPriceCents === null) return;

  // formatPriceEur rounds to whole euros, so a drop entirely inside the cents
  // (e.g. stored as 12000 -> 11950 from a form that lets cents through) can
  // render as the same figure on both sides of the email. A neighbour can't
  // see a drop they can't read, so it isn't worth an email. This only compares
  // the numeric rendering — "gratis" (newPriceCents === 0) never reaches
  // formatPriceEur in the template and can't collide with it here, since
  // formatPriceEur(0) is not what priceDropEmail would show.
  if (newPriceCents !== 0 && formatPriceEur(oldPriceCents) === formatPriceEur(newPriceCents)) return;

  const subscribers = await prisma.user.findMany({
    where: {
      status: 'approved',
      notifyOnNewListing: true,
      ...(after.ownerId ? { id: { not: after.ownerId } } : {}),
    },
    select: { email: true },
  });
  if (subscribers.length === 0) return;

  const tpl = priceDropEmail({
    listingTitle: after.title,
    listingUrl: `${env.APP_URL}/listing/${args.listingId}`,
    oldPriceCents,
    newPriceCents,
  });

  await sendEmail({
    bcc: subscribers.map((s) => s.email),
    ...tpl,
  });
}
