import { withAudit } from '@/lib/audit';
import { prisma } from '@/lib/db';
import type { Listing } from '@prisma/client';
import { externalServiceSchema, type ExternalServiceInput } from './schema';

type CreateArgs = { adminId: string; input: ExternalServiceInput };
type UpdateArgs = { adminId: string; listingId: string; input: ExternalServiceInput };
type DeleteArgs = { adminId: string; listingId: string };

export async function createExternalService({ adminId, input }: CreateArgs): Promise<Listing> {
  const parsed = externalServiceSchema.parse(input);
  const id = crypto.randomUUID();
  return withAudit(
    { adminId, action: 'created_external_service', targetType: 'listing', targetId: id },
    async (tx) => {
      const result = await tx.listing.create({
        data: {
          id,
          ownerId: null,
          kind: 'service',
          source: 'external',
          title: parsed.title,
          description: parsed.description,
          category: parsed.category,
          priceCents: null,
          isFree: false,
          state: 'active',
          externalContactJson: {
            name: parsed.contact.name,
            phone: parsed.contact.phone || null,
            email: parsed.contact.email || null,
            url: parsed.contact.url || null,
          },
          images: {
            createMany: {
              data: parsed.images.map((img, i) => ({ path: img.path, sortOrder: i })),
            },
          },
        },
      });
      return {
        result,
        snapshot: {
          id: result.id,
          title: result.title,
          category: result.category,
          contact: result.externalContactJson,
        },
      };
    },
  );
}

async function assertExternal(listingId: string) {
  const listing = await prisma.listing.findUnique({
    where: { id: listingId },
    select: { id: true, source: true, title: true, category: true },
  });
  if (!listing) throw new Error('not_found');
  if (listing.source !== 'external') throw new Error('not_external');
  return listing;
}

export async function updateExternalService({ adminId, listingId, input }: UpdateArgs): Promise<Listing> {
  await assertExternal(listingId);
  const parsed = externalServiceSchema.parse(input);
  return withAudit(
    { adminId, action: 'edited_listing', targetType: 'listing', targetId: listingId },
    async (tx) => {
      const before = await tx.listing.findUniqueOrThrow({
        where: { id: listingId },
        select: { title: true, category: true, externalContactJson: true },
      });
      await tx.listingImage.deleteMany({ where: { listingId } });
      const result = await tx.listing.update({
        where: { id: listingId },
        data: {
          title: parsed.title,
          description: parsed.description,
          category: parsed.category,
          externalContactJson: {
            name: parsed.contact.name,
            phone: parsed.contact.phone || null,
            email: parsed.contact.email || null,
            url: parsed.contact.url || null,
          },
          images: {
            createMany: {
              data: parsed.images.map((img, i) => ({ path: img.path, sortOrder: i })),
            },
          },
        },
      });
      return {
        result,
        snapshot: {
          before: { title: before.title, category: before.category, contact: before.externalContactJson },
          after: { title: result.title, category: result.category, contact: result.externalContactJson },
        },
      };
    },
  );
}

export async function deleteExternalService({ adminId, listingId }: DeleteArgs): Promise<void> {
  await assertExternal(listingId);
  await withAudit(
    { adminId, action: 'deleted_listing', targetType: 'listing', targetId: listingId },
    async (tx) => {
      const before = await tx.listing.findUniqueOrThrow({
        where: { id: listingId },
        select: { title: true, category: true, externalContactJson: true },
      });
      await tx.listing.delete({ where: { id: listingId } });
      return { result: undefined, snapshot: { title: before.title, category: before.category, contact: before.externalContactJson } };
    },
  );
}
