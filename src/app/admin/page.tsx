import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getTranslations } from 'next-intl/server';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const t = await getTranslations('admin.dashboard');
  const [pending, approved, total, externals, suggestions, openReports] = await Promise.all([
    prisma.user.count({ where: { status: 'pending' } }),
    prisma.user.count({ where: { status: 'approved' } }),
    prisma.user.count(),
    prisma.listing.count({ where: { source: 'external' } }),
    prisma.providerSuggestion.count({ where: { status: 'pending' } }),
    prisma.report.count({ where: { resolvedAt: null } }),
  ]);

  return (
    <main>
      <h1 className="mb-6 text-2xl font-bold">{t('title')}</h1>

      {/* `<nav>` because these rows are navigation, not a definition list —
          each Link jumps to the matching admin sub-page. `divide-y` replaces
          the former `<dl>` visually; aria-label gives AT a summary. */}
      <nav aria-label={t('title')} className="divide-y divide-text-muted/10">
        <Row label={t('pending')} value={pending} highlight={pending > 0} href="/admin/users?status=pending" />
        <Row label={t('pendingSuggestions')} value={suggestions} highlight={suggestions > 0} href="/admin/suggestions" />
        <Row label={t('openReports')} value={openReports} highlight={openReports > 0} href="/admin/reports" />
        <Row label={t('users')} value={approved} href="/admin/users?status=approved" />
        <Row label={t('totalUsers')} value={total} href="/admin/users" />
        <Row label={t('externalServices')} value={externals} href="/admin/external-services" />
      </nav>
    </main>
  );
}

function Row({
  label,
  value,
  href,
  highlight,
}: {
  label: string;
  value: number;
  href: string;
  highlight?: boolean;
}) {
  return (
    <Link
      href={href}
      className="flex items-baseline justify-between py-3 hover:bg-mint-soft/50 focus-visible:outline-primary"
    >
      <span className={highlight ? 'text-base font-semibold text-primary' : 'text-base text-text'}>
        {label}
      </span>
      <span className={highlight ? 'text-2xl font-bold text-primary' : 'text-2xl font-semibold text-text-muted'}>
        {value}
      </span>
    </Link>
  );
}
