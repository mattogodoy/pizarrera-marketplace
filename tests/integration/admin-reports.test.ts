import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import {
  hideListingByReport,
  banOwnerByReport,
  dismissReport,
} from '@/features/admin/reports/service';

async function setup() {
  const admin = await prisma.user.create({
    data: { email: `a+${Math.random()}@a.a`, passwordHash: 'x', name: 'A', phone: '1', isAdmin: true, status: 'approved' },
  });
  const owner = await prisma.user.create({
    data: { email: `o+${Math.random()}@o.o`, passwordHash: 'x', name: 'O', phone: '1', status: 'approved' },
  });
  const listing = await prisma.listing.create({
    data: {
      ownerId: owner.id,
      kind: 'product',
      source: 'member',
      title: 'T',
      description: 'Descripción de prueba.',
      category: 'TOOLS',
      priceCents: 100,
      isFree: false,
      state: 'active',
    },
  });
  const report = await prisma.report.create({
    data: { listingId: listing.id, reporterId: admin.id, reason: 'spam' },
  });
  return { admin, owner, listing, report };
}

describe('admin reports service', () => {
  beforeEach(async () => {
    await prisma.report.deleteMany();
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('hideListingByReport hides the listing and marks the report resolved', async () => {
    const { admin, listing, report } = await setup();
    await hideListingByReport({ adminId: admin.id, reportId: report.id });
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).state).toBe('hidden');
    const r = await prisma.report.findUniqueOrThrow({ where: { id: report.id } });
    expect(r.resolvedAt).not.toBeNull();
    expect((await prisma.adminAction.findFirstOrThrow()).action).toBe('hid_listing_via_report');
  });

  it('banOwnerByReport soft-deletes the owner and hides their listings', async () => {
    const { admin, owner, report } = await setup();
    await banOwnerByReport({ adminId: admin.id, reportId: report.id });
    const reread = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
    expect(reread.status).toBe('deleted');
    const listings = await prisma.listing.findMany({ where: { ownerId: owner.id } });
    expect(listings.every((l) => l.state === 'hidden')).toBe(true);
    expect((await prisma.adminAction.findFirstOrThrow()).action).toBe('banned_user');
  });

  it('banOwnerByReport on an external listing hides it and records the no-owner note', async () => {
    const admin = await prisma.user.create({
      data: { email: `a+${Math.random()}@a.a`, passwordHash: 'x', name: 'A', phone: '1', isAdmin: true, status: 'approved' },
    });
    const external = await prisma.listing.create({
      data: {
        kind: 'service', source: 'external', title: 'Externo', description: 'Descripción del servicio externo.',
        category: 'GARDENING', priceCents: null, isFree: false, state: 'active',
        externalContactJson: { name: 'Juan', phone: '600' },
      },
    });
    const report = await prisma.report.create({
      data: { listingId: external.id, reporterId: admin.id, reason: 'spam' },
    });
    await banOwnerByReport({ adminId: admin.id, reportId: report.id });
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: external.id } })).state).toBe('hidden');
    const action = await prisma.adminAction.findFirstOrThrow({ where: { action: 'banned_user' } });
    const snapshot = action.snapshotJson as { note?: string };
    expect(snapshot.note).toMatch(/external listing/i);
  });

  it('dismissReport marks report resolved without touching the listing', async () => {
    const { admin, listing, report } = await setup();
    await dismissReport({ adminId: admin.id, reportId: report.id });
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })).state).toBe('active');
    const r = await prisma.report.findUniqueOrThrow({ where: { id: report.id } });
    expect(r.resolvedAt).not.toBeNull();
    expect((await prisma.adminAction.findFirstOrThrow()).action).toBe('dismissed_report');
  });
});
