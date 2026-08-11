import { describe, it, expect, beforeEach, vi } from 'vitest';

// Hoisted above the imports below by Vitest — the notifier must never reach a
// real SMTP transport in tests.
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => {}) }));

import { prisma } from '@/lib/db';
import { sendEmail } from '@/lib/email';
import { createListing, updateListing } from '@/features/listings/service';
import {
  readPriceSnapshot,
  notifySubscribersOfPriceDrop,
} from '@/features/listings/notifications';
import type { UserStatus } from '@prisma/client';

const sendEmailMock = vi.mocked(sendEmail);

async function makeUser(opts: { status?: UserStatus; notify?: boolean } = {}) {
  return prisma.user.create({
    data: {
      email: `u+${Math.random()}@a.a`,
      passwordHash: 'x',
      name: 'U',
      phone: '1',
      status: opts.status ?? 'approved',
      notifyOnNewListing: opts.notify ?? true,
    },
  });
}

const baseProduct = {
  kind: 'product' as const,
  title: 'Bicicleta',
  description: 'Funciona bien.',
  category: 'TOOLS',
  priceCents: 12000,
  isFree: false,
  images: [{ path: 'uploads/2026/04/a.webp', sortOrder: 0 }],
};

// Mirrors what the actions do: snapshot, update, then notify.
async function dropPriceTo(ownerId: string, listingId: string, priceCents: number | null, isFree = false) {
  const before = await readPriceSnapshot(listingId);
  await updateListing({
    ownerId,
    listingId,
    input: { ...baseProduct, priceCents, isFree },
  });
  if (before) await notifySubscribersOfPriceDrop({ listingId, before });
}

function bccList(): string[] {
  const arg = sendEmailMock.mock.calls[0]![0]!;
  const bcc = arg.bcc!;
  return Array.isArray(bcc) ? bcc : [bcc];
}

describe('price-drop notifications', () => {
  beforeEach(async () => {
    sendEmailMock.mockClear();
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('bccs approved, opted-in neighbours and excludes the owner', async () => {
    const owner = await makeUser();
    const neighbour = await makeUser();
    const optedOut = await makeUser({ notify: false });
    const pending = await makeUser({ status: 'pending' });
    const rejected = await makeUser({ status: 'rejected' });

    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, 8000);

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const arg = sendEmailMock.mock.calls[0]![0]!;
    // BCC is the whole point: `to` must never be set, or every recipient's
    // address leaks to every other recipient.
    expect(arg.to).toBeUndefined();
    const bcc = bccList();
    expect(bcc).toContain(neighbour.email);
    expect(bcc).not.toContain(owner.email);
    expect(bcc).not.toContain(optedOut.email);
    expect(bcc).not.toContain(pending.email);
    expect(bcc).not.toContain(rejected.email);
  });

  it('states the old and the new price in the email', async () => {
    const owner = await makeUser();
    await makeUser();
    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, 8000);

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const arg = sendEmailMock.mock.calls[0]![0]!;
    expect(arg.subject).toContain('Bicicleta');
    expect(arg.text).toMatch(/120/);
    expect(arg.text).toMatch(/80/);
    expect(arg.text).toContain(`/listing/${listing.id}`);
  });

  it('stays quiet when the drop is invisible in whole euros', async () => {
    // 120,00 € -> 119,50 € both round to "120 €" under formatPriceEur, which
    // would otherwise email a "drop" a neighbour can't actually see.
    const owner = await makeUser();
    await makeUser();
    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, 11950);

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('notifies when the product becomes free', async () => {
    const owner = await makeUser();
    await makeUser();
    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, null, true);

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock.mock.calls[0]![0]!.text).toMatch(/gratis/);
  });

  it('stays quiet on a price increase', async () => {
    const owner = await makeUser();
    await makeUser();
    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, 15000);

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('stays quiet when there is nobody left to tell', async () => {
    const owner = await makeUser();
    const listing = await createListing({ ownerId: owner.id, input: baseProduct });
    await dropPriceTo(owner.id, listing.id, 8000);

    expect(sendEmailMock).not.toHaveBeenCalled();
  });

  it('returns null for a listing that does not exist', async () => {
    expect(await readPriceSnapshot('11111111-1111-1111-1111-111111111111')).toBeNull();
  });
});
