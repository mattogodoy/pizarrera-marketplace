import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import {
  createExternalService,
  updateExternalService,
  deleteExternalService,
} from '@/features/admin/external-services/service';

async function makeAdmin() {
  return prisma.user.create({
    data: {
      email: `admin+${Math.random()}@a.a`,
      passwordHash: 'x',
      name: 'Admin',
      phone: '0',
      isAdmin: true,
      status: 'approved',
    },
  });
}

const base = {
  title: 'Fontanería El Pino',
  description: 'Fontanería local de confianza.',
  category: 'ELECTRICAL_PLUMBING',
  images: [{ path: 'uploads/2026/04/x.webp', sortOrder: 0 }],
  contact: { name: 'Juan Pérez', phone: '600111222', email: '', url: '' },
};

describe('admin external-service service', () => {
  beforeEach(async () => {
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('createExternalService writes a listing with source=external, ownerId=null, and audits', async () => {
    const admin = await makeAdmin();
    const r = await createExternalService({ adminId: admin.id, input: base });
    expect(r.source).toBe('external');
    expect(r.kind).toBe('service');
    expect(r.ownerId).toBeNull();
    expect(r.externalContactJson).toMatchObject({ name: 'Juan Pérez', phone: '600111222' });

    const a = await prisma.adminAction.findFirstOrThrow();
    expect(a.action).toBe('created_external_service');
    expect(a.targetId).toBe(r.id);
  });

  it('updateExternalService replaces images and updates contact, audits with edited_listing', async () => {
    const admin = await makeAdmin();
    const created = await createExternalService({ adminId: admin.id, input: base });
    const updated = await updateExternalService({
      adminId: admin.id,
      listingId: created.id,
      input: {
        ...base,
        title: 'Fontanería Nueva',
        images: [
          { path: 'uploads/2026/04/a.webp', sortOrder: 0 },
          { path: 'uploads/2026/04/b.webp', sortOrder: 1 },
        ],
        contact: { name: 'Ana', phone: '601', email: 'ana@example.com', url: '' },
      },
    });
    expect(updated.title).toBe('Fontanería Nueva');
    const imgs = await prisma.listingImage.findMany({ where: { listingId: created.id }, orderBy: { sortOrder: 'asc' } });
    expect(imgs.length).toBe(2);

    const actions = await prisma.adminAction.findMany({ orderBy: { createdAt: 'asc' } });
    expect(actions.map((a) => a.action)).toEqual(['created_external_service', 'edited_listing']);
  });

  it('deleteExternalService refuses to delete member listings', async () => {
    const admin = await makeAdmin();
    const member = await prisma.user.create({
      data: { email: 'm@m.m', passwordHash: 'x', name: 'M', phone: '1', status: 'approved' },
    });
    const memberListing = await prisma.listing.create({
      data: {
        ownerId: member.id,
        kind: 'service',
        source: 'member',
        title: 'Member service',
        description: 'Member-owned service description.',
        category: 'CLEANING',
        priceCents: null,
        isFree: false,
        state: 'active',
      },
    });
    await expect(
      deleteExternalService({ adminId: admin.id, listingId: memberListing.id }),
    ).rejects.toThrow();
  });

  it('deleteExternalService deletes an external listing and audits', async () => {
    const admin = await makeAdmin();
    const created = await createExternalService({ adminId: admin.id, input: base });
    await deleteExternalService({ adminId: admin.id, listingId: created.id });
    expect(await prisma.listing.count()).toBe(0);
    const actions = await prisma.adminAction.findMany({ orderBy: { createdAt: 'asc' } });
    expect(actions.map((a) => a.action)).toEqual(['created_external_service', 'deleted_listing']);
  });
});
