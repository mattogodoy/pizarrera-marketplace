import { getTranslations } from 'next-intl/server';
import { SignupForm } from './SignupForm';

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ sent?: string }> }) {
  const t = await getTranslations('auth.signup');
  const { sent } = await searchParams;

  if (sent) {
    return (
      <main className="mx-auto max-w-md px-4 py-10">
        <h1 className="text-2xl font-bold">{t('title')}</h1>
        <p className="mt-4 rounded-lg bg-mint-soft p-4 text-primary">{t('success')}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <SignupForm />
    </main>
  );
}
