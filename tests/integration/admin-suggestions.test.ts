import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '@/lib/db';
import {
  acceptSuggestion,
  rejectSuggestion,
} from '@/features/admin/suggestions/service';

async function makeAdmin() {
  return prisma.user.create({
    data: { email: `a+${Math.random()}@a.a`, passwordHash: 'x', name: 'A', phone: '1', isAdmin: true, status: 'approved' },
  });
}
async function makeUser() {
  return prisma.user.create({
    data: { email: `u+${Math.random()}@u.u`, passwordHash: 'x', name: 'U', phone: '1', status: 'approved' },
  });
}
async function makeSuggestion(suggestedById: string) {
  return prisma.providerSuggestion.create({
    data: {
      suggestedById,
      name: 'Fontanero Paco',
      category: 'ELECTRICAL_PLUMBING',
      contact: '600111222',
      notes: 'Notas',
      status: 'pending',
    },
  });
}

describe('admin suggestions service', () => {
  beforeEach(async () => {
    await prisma.providerSuggestion.deleteMany();
    await prisma.listingImage.deleteMany();
    await prisma.listing.deleteMany();
    await prisma.adminAction.deleteMany();
    await prisma.user.deleteMany();
  });

  it('acceptSuggestion marks it accepted and audits', async () => {
    const admin = await makeAdmin();
    const u = await makeUser();
    const s = await makeSuggestion(u.id);
    await acceptSuggestion({ adminId: admin.id, suggestionId: s.id });
    expect((await prisma.providerSuggestion.findUniqueOrThrow({ where: { id: s.id } })).status).toBe('accepted');
    const a = await prisma.adminAction.findFirstOrThrow();
    expect(a.action).toBe('accepted_suggestion');
    expect(a.targetId).toBe(s.id);
  });

  it('rejectSuggestion marks it rejected with an optional note', async () => {
    const admin = await makeAdmin();
    const u = await makeUser();
    const s = await makeSuggestion(u.id);
    await rejectSuggestion({ adminId: admin.id, suggestionId: s.id, note: 'no data' });
    const reread = await prisma.providerSuggestion.findUniqueOrThrow({ where: { id: s.id } });
    expect(reread.status).toBe('rejected');
    const a = await prisma.adminAction.findFirstOrThrow();
    expect(a.action).toBe('rejected_suggestion');
    expect(a.notes).toBe('no data');
  });
});
