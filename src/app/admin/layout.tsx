import { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('admin');
  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[220px_1fr]">
      <aside className="flex flex-col gap-2 text-sm">
        <p className="mb-2 font-semibold uppercase tracking-wider text-text-muted">{t('dashboard.title')}</p>
        <Link href="/admin" className="hover:text-primary">Dashboard</Link>
        <Link href="/admin/users" className="hover:text-primary">{t('dashboard.users')}</Link>
        <Link href="/admin/external-services" className="hover:text-primary">{t('externalServices.title')}</Link>
        <Link href="/admin/suggestions" className="hover:text-primary">{t('suggestions.title')}</Link>
        <Link href="/admin/reports" className="hover:text-primary">{t('reports.title')}</Link>
        <Link href="/admin/audit" className="hover:text-primary">{t('audit.title')}</Link>
      </aside>
      <section>{children}</section>
    </div>
  );
}
