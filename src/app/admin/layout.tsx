import { ReactNode } from 'react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('admin');
  const [pendingUsers, pendingSuggestions, openReports] = await Promise.all([
    prisma.user.count({ where: { status: 'pending' } }),
    prisma.providerSuggestion.count({ where: { status: 'pending' } }),
    prisma.report.count({ where: { resolvedAt: null } }),
  ]);

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 md:grid-cols-[220px_1fr]">
      <aside className="flex flex-col gap-2 text-sm">
        <p className="mb-2 font-semibold uppercase tracking-wider text-text-muted">{t('dashboard.title')}</p>
        <Link href="/admin" className="hover:text-primary">{t('dashboard.nav')}</Link>
        <NavItemWithBadge
          href="/admin/users?status=pending"
          label={t('dashboard.users')}
          count={pendingUsers}
          ariaLabel={`${pendingUsers} usuarios pendientes de aprobación`}
        />
        <Link href="/admin/listings" className="hover:text-primary">{t('listings.title')}</Link>
        <Link href="/admin/external-services" className="hover:text-primary">{t('externalServices.title')}</Link>
        <NavItemWithBadge
          href="/admin/suggestions"
          label={t('suggestions.title')}
          count={pendingSuggestions}
          ariaLabel={`${pendingSuggestions} sugerencias pendientes`}
        />
        <NavItemWithBadge
          href="/admin/reports"
          label={t('reports.title')}
          count={openReports}
          ariaLabel={`${openReports} reportes pendientes`}
        />
        <Link href="/admin/audit" className="hover:text-primary">{t('audit.title')}</Link>
      </aside>
      <section>{children}</section>
    </div>
  );
}

function NavItemWithBadge({
  href,
  label,
  count,
  ariaLabel,
}: {
  href: string;
  label: string;
  count: number;
  ariaLabel: string;
}) {
  return (
    <Link href={href} className="flex items-center justify-between gap-2 hover:text-primary">
      <span>{label}</span>
      {count > 0 && (
        <span
          aria-label={ariaLabel}
          className="min-w-[20px] rounded-full bg-danger px-1.5 py-0.5 text-center text-[10px] font-semibold text-danger-fg"
        >
          {count}
        </span>
      )}
    </Link>
  );
}

