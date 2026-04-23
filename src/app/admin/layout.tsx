import { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('admin');
  const openReports = await prisma.report.count({ where: { resolvedAt: null } });

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[220px_1fr]">
      <aside className="flex flex-col gap-2 text-sm">
        <p className="mb-2 font-semibold uppercase tracking-wider text-text-muted">{t('dashboard.title')}</p>
        <Link href="/admin" className="hover:text-primary">Dashboard</Link>
        <Link href="/admin/users" className="hover:text-primary">{t('dashboard.users')}</Link>
        <Link href="/admin/external-services" className="hover:text-primary">{t('externalServices.title')}</Link>
        <Link href="/admin/suggestions" className="hover:text-primary">{t('suggestions.title')}</Link>
        <Link
          href="/admin/reports"
          className="flex items-center justify-between gap-2 hover:text-primary"
        >
          <span>{t('reports.title')}</span>
          {openReports > 0 && (
            <span
              aria-label={`${openReports} reportes pendientes`}
              className="min-w-[20px] rounded-full bg-red-600 px-1.5 py-0.5 text-center text-[10px] font-semibold text-white"
            >
              {openReports}
            </span>
          )}
        </Link>
        <Link href="/admin/audit" className="hover:text-primary">{t('audit.title')}</Link>
      </aside>
      <section>{children}</section>
    </div>
  );
}
