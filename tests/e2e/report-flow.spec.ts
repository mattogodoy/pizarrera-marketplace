import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

function runScript(script: string): string {
  const projectRoot = process.cwd();
  const tmp = join(projectRoot, `.e2e-${Date.now()}-${Math.random().toString(36).slice(2)}.cjs`);
  writeFileSync(tmp, script);
  try {
    return execSync(`node ${tmp}`, { cwd: projectRoot }).toString();
  } finally {
    unlinkSync(tmp);
  }
}

test.describe('report flow', () => {
  let listingId = '';

  test.beforeAll(() => {
    const out = runScript(`
      const { PrismaClient } = require('@prisma/client');
      const bcrypt = require('bcryptjs');
      const prisma = new PrismaClient();
      (async () => {
        const hash = await bcrypt.hash('reporter-pass', 12);
        await prisma.user.upsert({
          where: { email: 'reporter@example.com' },
          update: { passwordHash: hash, status: 'approved' },
          create: { email: 'reporter@example.com', passwordHash: hash, name: 'Reporter', phone: '1', status: 'approved' },
        });
        const owner = await prisma.user.upsert({
          where: { email: 'owner+report@example.com' },
          update: { name: 'Owner', status: 'approved' },
          create: { email: 'owner+report@example.com', passwordHash: 'x', name: 'Owner', phone: '1', status: 'approved' },
        });
        const l = await prisma.listing.create({
          data: {
            ownerId: owner.id,
            kind: 'product',
            source: 'member',
            title: 'Reportable test item',
            description: 'Una descripción de algo cuestionable.',
            category: 'TOOLS',
            priceCents: 100,
            isFree: false,
            state: 'active',
            images: { create: [{ path: 'uploads/2026/04/x.webp', sortOrder: 0 }] },
          },
        });
        process.stdout.write(l.id);
        await prisma.$disconnect();
      })();
    `);
    listingId = out.trim();
  });

  test('logged-in user can report a listing', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/correo/i).fill('reporter@example.com');
    await page.getByLabel(/contraseña/i).fill('reporter-pass');
    await page.getByRole('button', { name: /entrar/i }).click();
    await expect(page).toHaveURL('/');

    await page.goto(`/listing/${listingId}`);
    await expect(page.getByRole('heading', { name: /Reportable test item/i })).toBeVisible();

    await page.getByRole('link', { name: /reportar publicación/i }).first().click();
    await expect(page).toHaveURL(new RegExp(`/listing/${listingId}/report$`));

    await page.getByLabel(/motivo/i).fill('contenido inapropiado');
    await page.getByRole('button', { name: /enviar reporte/i }).click();
    await expect(page.getByText(/gracias/i)).toBeVisible();
  });
});
