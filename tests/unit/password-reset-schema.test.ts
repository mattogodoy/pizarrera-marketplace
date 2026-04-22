import { describe, it, expect } from 'vitest';
import {
  requestResetSchema,
  resetPasswordSchema,
} from '@/features/auth/password-reset-schema';

describe('requestResetSchema', () => {
  it('accepts a valid email', () => {
    expect(requestResetSchema.safeParse({ email: 'a@b.co' }).success).toBe(true);
  });
  it('rejects an obviously bad email', () => {
    expect(requestResetSchema.safeParse({ email: 'not-an-email' }).success).toBe(false);
  });
  it('lowercases and trims the email', () => {
    const r = requestResetSchema.parse({ email: '  MARIA@Example.COM  ' });
    expect(r.email).toBe('maria@example.com');
  });
});

describe('resetPasswordSchema', () => {
  it('accepts a well-formed token + password', () => {
    expect(
      resetPasswordSchema.safeParse({ token: 'a'.repeat(43), password: 'correcthorse' }).success,
    ).toBe(true);
  });
  it('rejects short passwords', () => {
    expect(
      resetPasswordSchema.safeParse({ token: 'a'.repeat(43), password: 'short' }).success,
    ).toBe(false);
  });
  it('rejects an empty token', () => {
    expect(resetPasswordSchema.safeParse({ token: '', password: 'correcthorse' }).success).toBe(false);
  });
});
