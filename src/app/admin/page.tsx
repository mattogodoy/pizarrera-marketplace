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
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-3">
        <Stat label={t('pending')} value={pending} emphasis={pending > 0} />
        <Stat label={t('users')} value={approved} />
        <Stat label="Total" value={total} />
        <Stat label="Servicios externos" value={externals} />
        <Stat label="Sugerencias pendientes" value={suggestions} emphasis={suggestions > 0} />
        <Stat label="Reportes abiertos" value={openReports} emphasis={openReports > 0} />
      </dl>
    </main>
  );
}

function Stat({ label, value, emphasis }: { label: string; value: number; emphasis?: boolean }) {
  return (
    <div className={`rounded-lg bg-surface p-4 shadow-sm ${emphasis ? 'border-l-4 border-primary' : ''}`}>
      <dt className="text-xs uppercase tracking-wider text-text-muted">{label}</dt>
      <dd className="mt-1 text-2xl font-bold">{value}</dd>
    </div>
  );
}
