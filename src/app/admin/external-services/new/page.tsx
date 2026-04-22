import { getTranslations } from 'next-intl/server';
import { ExternalServiceForm } from './NewExternalServiceForm';

export const dynamic = 'force-dynamic';

export default async function NewExternalServicePage() {
  const t = await getTranslations('admin.externalServices');
  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('newCta')}</h1>
      <ExternalServiceForm
        mode="create"
        initial={{
          title: '', description: '', category: 'OTHER', images: [],
          contact: { name: '', phone: '', email: '', url: '' },
        }}
      />
    </main>
  );
}
