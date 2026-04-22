import { getTranslations } from 'next-intl/server';
import { ResetForm } from './ResetForm';

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const t = await getTranslations('auth.reset');
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <ResetForm token={token ?? null} />
    </main>
  );
}
