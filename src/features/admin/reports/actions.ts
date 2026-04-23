'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import {
  hideListingByReport,
  banOwnerByReport,
  dismissReport,
} from './service';
import { revalidateListingPages } from '@/features/listings/revalidate';
import { requireAdminId } from '@/features/shared';

export async function hideListingByReportAction(reportId: string) {
  const adminId = await requireAdminId();
  await hideListingByReport({ adminId, reportId });
  revalidatePath('/admin/reports');
  revalidateListingPages();
  redirect('/admin/reports');
}

export async function banOwnerByReportAction(reportId: string) {
  const adminId = await requireAdminId();
  await banOwnerByReport({ adminId, reportId });
  revalidatePath('/admin/reports');
  revalidateListingPages();
  redirect('/admin/reports');
}

export async function dismissReportAction(reportId: string) {
  const adminId = await requireAdminId();
  await dismissReport({ adminId, reportId });
  revalidatePath('/admin/reports');
  redirect('/admin/reports');
}
