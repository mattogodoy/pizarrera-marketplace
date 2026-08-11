import { describe, it, expect } from 'vitest';
import {
  signupAcknowledgementEmail,
  newSignupAdminEmail,
  passwordResetEmail,
  priceDropEmail,
} from '@/lib/email-templates';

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

describe('priceDropEmail', () => {
  const base = {
    listingTitle: 'Bicicleta de paseo',
    listingUrl: 'https://app.local/listing/abc',
    oldPriceCents: 10000,
    newPriceCents: 8000,
  };

  it('names the listing in the subject', () => {
    const { subject } = priceDropEmail(base);
    expect(subject).toMatch(/bajada de precio/i);
    expect(subject).toContain('Bicicleta de paseo');
  });

  it('states both the old and the new price', () => {
    const { text, html } = priceDropEmail(base);
    // Pins the order: "de 100 € a 80 €", not the reverse. \s matches the
    // non-breaking space vitest sees before "€" — a literal space would not.
    expect(text).toMatch(/de\s*100.*a\s*80/);
    expect(html).toMatch(/de\s*100.*a\s*80/);
  });

  it('says "gratis" instead of 0 € when the item is given away', () => {
    const { text, html } = priceDropEmail({ ...base, newPriceCents: 0 });
    expect(text).toMatch(/gratis/);
    expect(text).toMatch(/se regala/);
    expect(html).toMatch(/gratis/);
    // Not "de 100 € a 0 €" — a neighbour says "gratis".
    expect(text).toMatch(/a gratis/);
    expect(text).not.toMatch(/a 0\s*€/);
  });

  it('links to the listing and mentions how to turn the alerts off', () => {
    const { html, text } = priceDropEmail(base);
    expect(html).toContain('https://app.local/listing/abc');
    expect(text).toContain('https://app.local/listing/abc');
    expect(text).toMatch(/desactivar estos avisos/);
  });

  it('escapes HTML in the title', () => {
    const { html, text } = priceDropEmail({ ...base, listingTitle: 'Silla <b>&</b>' });
    expect(html).toContain('&lt;b&gt;&amp;&lt;/b&gt;');
    expect(html).not.toContain('<b>&</b>');
    expect(text).toContain('Silla <b>&</b>');
  });
});
