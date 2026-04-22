import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getExternalServiceById } from '@/features/admin/external-services/queries';
import { ExternalServiceForm } from '../../new/NewExternalServiceForm';

export const dynamic = 'force-dynamic';

export default async function EditExternalServicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getExternalServiceById(id);
  if (!listing || listing.source !== 'external') notFound();
  const t = await getTranslations('admin.externalServices');

  const contact = (listing.externalContactJson ?? {}) as Record<string, string | null | undefined>;

  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <ExternalServiceForm
        mode="edit"
        initial={{
          id: listing.id,
          title: listing.title,
          description: listing.description,
          category: listing.category,
          images: listing.images.map((i) => ({ path: i.path, sortOrder: i.sortOrder })),
          contact: {
            name: String(contact.name ?? ''),
            phone: String(contact.phone ?? ''),
            email: String(contact.email ?? ''),
            url: String(contact.url ?? ''),
          },
        }}
      />
    </main>
  );
}
