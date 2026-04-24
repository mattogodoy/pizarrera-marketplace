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
      <aside className="flex flex-col">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-text-muted">
          {t('dashboard.title')}
        </p>
        <NavItem href="/admin">{t('dashboard.nav')}</NavItem>
        <NavItem
          href="/admin/users?status=pending"
          count={pendingUsers}
          ariaLabel={`${pendingUsers} usuarios pendientes de aprobación`}
        >
          {t('dashboard.users')}
        </NavItem>
        <NavItem href="/admin/listings">{t('listings.title')}</NavItem>
        <NavItem href="/admin/external-services">{t('externalServices.title')}</NavItem>
        <NavItem
          href="/admin/suggestions"
          count={pendingSuggestions}
          ariaLabel={`${pendingSuggestions} sugerencias pendientes`}
        >
          {t('suggestions.title')}
        </NavItem>
        <NavItem
          href="/admin/reports"
          count={openReports}
          ariaLabel={`${openReports} reportes pendientes`}
        >
          {t('reports.title')}
        </NavItem>
        <NavItem href="/admin/audit">{t('audit.title')}</NavItem>
      </aside>
      <section>{children}</section>
    </div>
  );
}

function NavItem({
  href,
  count,
  ariaLabel,
  children,
}: {
  href: string;
  count?: number;
  ariaLabel?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="-mx-2 flex min-h-[44px] items-center justify-between gap-2 rounded-lg px-2 text-base hover:bg-mint-soft focus-visible:outline-primary"
    >
      <span>{children}</span>
      {count !== undefined && count > 0 && (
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
