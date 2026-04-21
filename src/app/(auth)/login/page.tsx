import { getTranslations } from 'next-intl/server';
import { LoginForm } from './LoginForm';

export default async function LoginPage() {
  const t = await getTranslations('auth.login');
  return (
    <main className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>
      <LoginForm />
    </main>
  );
}
