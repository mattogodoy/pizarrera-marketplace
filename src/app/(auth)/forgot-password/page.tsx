import { getTranslations } from 'next-intl/server';
import { ForgotForm } from './ForgotForm';

export default async function ForgotPasswordPage() {
  const t = await getTranslations('auth.forgot');
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <ForgotForm />
    </main>
  );
}
