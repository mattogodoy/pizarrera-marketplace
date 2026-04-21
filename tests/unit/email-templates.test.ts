import { describe, it, expect } from 'vitest';
import { signupAcknowledgementEmail, newSignupAdminEmail } from '@/lib/email-templates';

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
