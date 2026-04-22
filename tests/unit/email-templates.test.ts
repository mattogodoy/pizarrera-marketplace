import { describe, it, expect } from 'vitest';
import { signupAcknowledgementEmail, newSignupAdminEmail, passwordResetEmail } from '@/lib/email-templates';

describe('email templates', () => {
  it('includes user name in acknowledgement', () => {
    const { subject, html } = signupAcknowledgementEmail({ name: 'María' });
    expect(subject).toMatch(/cuenta/i);
    expect(html).toContain('María');
  });

  it('includes approval link in admin notification', () => {
    const { html } = newSignupAdminEmail({
      userName: 'María',
      userEmail: 'maria@example.com',
      approvalUrl: 'https://app.local/admin/users/abc',
    });
    expect(html).toContain('https://app.local/admin/users/abc');
    expect(html).toContain('maria@example.com');
  });
});

describe('passwordResetEmail', () => {
  it('includes the reset link and user name', () => {
    const { subject, html, text } = passwordResetEmail({
      name: 'María',
      resetUrl: 'https://example.com/reset-password?token=abc',
    });
    expect(subject).toMatch(/contraseña/i);
    expect(html).toContain('María');
    expect(html).toContain('https://example.com/reset-password?token=abc');
    expect(text).toContain('https://example.com/reset-password?token=abc');
  });
});
