import { test, expect } from '@playwright/test';

test('home renders and signup form is reachable', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: /La Pizarrera/i })).toBeVisible();

  await page.getByRole('link', { name: /Crear cuenta/i }).click();
  await expect(page).toHaveURL(/\/signup$/);
  await expect(page.getByRole('heading', { name: /Crear cuenta/i })).toBeVisible();
});
