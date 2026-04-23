import { test, expect } from '@playwright/test';
import { execSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function seedApprovedUser(email: string, password: string) {
  const projectRoot = process.cwd();
  const tmp = join(projectRoot, `.seed-${Date.now()}.cjs`);
  const script = [
    "const { PrismaClient } = require('@prisma/client');",
    "const bcrypt = require('bcryptjs');",
    "const prisma = new PrismaClient();",
    "(async () => {",
    `  const hash = await bcrypt.hash(${JSON.stringify(password)}, 12);`,
    "  await prisma.user.upsert({",
    `    where: { email: ${JSON.stringify(email)} },`,
    "    update: { passwordHash: hash, status: 'approved', isAdmin: false },",
    `    create: { email: ${JSON.stringify(email)}, passwordHash: hash, name: 'Seeded', phone: '000', status: 'approved' },`,
    "  });",
    "  await prisma.$disconnect();",
    "})();",
  ].join('\n');
  writeFileSync(tmp, script);
  try {
    execSync(`node ${tmp}`, { stdio: 'inherit', cwd: projectRoot });
  } finally {
    unlinkSync(tmp);
  }
}

test.describe('listing flow', () => {
  test.beforeAll(() => {
    seedApprovedUser('e2e.user@example.com', 'passw0rd-e2e');
  });

  test('logged-in user creates a listing and sees it on the home page', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel(/correo/i).fill('e2e.user@example.com');
    await page.getByLabel(/contraseña/i).fill('passw0rd-e2e');
    await page.getByRole('button', { name: /entrar/i }).click();
    await expect(page).toHaveURL('/');

    await page.getByRole('link', { name: /publicar/i }).first().click();
    await expect(page).toHaveURL(/\/new-listing/);

    // Step 1: kind (pre-selected product) — Next
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 2: title
    await page.getByLabel(/título/i).fill('Bicicleta de prueba');
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 3: description
    await page.locator('textarea#description').fill('Una descripción larga de la bicicleta de prueba.');
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 4: price — mark as free
    await page.getByRole('checkbox', { name: /regalo/i }).check();
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 5: category — TOOLS
    await page.getByRole('button', { name: /herramientas/i }).click();
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 6: photos — upload the pixel fixture
    await page.setInputFiles('input[type=file]', 'tests/fixtures/pixel.png');
    await expect(page.getByText(/subiendo/i)).toHaveCount(0, { timeout: 10_000 });
    await page.getByRole('button', { name: /siguiente/i }).click();
    // Step 7: review → publish
    await page.getByRole('button', { name: /publicar/i }).click();

    await expect(page).toHaveURL(/\/listing\/[\w-]+$/);
    await expect(page.getByRole('heading', { name: /Bicicleta de prueba/i })).toBeVisible();

    await page.goto('/');
    // The listing card renders the title inside a <h2>; scope the lookup so
    // strict mode doesn't trip when earlier E2E runs leave siblings behind.
    await expect(
      page.getByRole('heading', { level: 2, name: 'Bicicleta de prueba' }).first(),
    ).toBeVisible();
  });
});
