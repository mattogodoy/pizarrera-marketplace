import { test, expect } from '@playwright/test';

test.describe('password reset UI', () => {
  test('forgot-password form shows the success banner after submission', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: /restablecer contraseña/i })).toBeVisible();

    await page.getByLabel(/correo/i).fill('nobody-that-exists@example.com');
    await page.getByRole('button', { name: /enviar enlace/i }).click();

    // Success banner is shown regardless of whether the email exists — the
    // action intentionally doesn't leak existence. That's the whole point.
    await expect(page.getByText(/si la dirección está registrada/i)).toBeVisible();
  });

  test('reset-password page with no token shows the tokenMissing error', async ({ page }) => {
    await page.goto('/reset-password');
    await expect(page.getByText(/el enlace está incompleto/i)).toBeVisible();
  });

  test('login page exposes the "forgot password" link', async ({ page }) => {
    await page.goto('/login');
    const link = page.getByRole('link', { name: /olvidé mi contraseña/i });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\/forgot-password$/);
  });
});
