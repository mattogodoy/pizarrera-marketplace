import { describe, it, expect } from 'vitest';
import { signupSchema, loginSchema } from '@/features/auth/schema';

describe('signupSchema', () => {
  it('accepts a valid payload', () => {
    const r = signupSchema.safeParse({
      name: 'María López',
      email: 'maria@example.com',
      phone: '600111222',
      address: '',
      password: 'correcthorse',
    });
    expect(r.success).toBe(true);
  });

  it('rejects short passwords', () => {
    const r = signupSchema.safeParse({ name: 'x', email: 'a@b.co', phone: '1', address: '', password: 'short' });
    expect(r.success).toBe(false);
  });
});

describe('loginSchema', () => {
  it('requires email and password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.co', password: 'whatever' }).success).toBe(true);
    expect(loginSchema.safeParse({ email: 'nope', password: '' }).success).toBe(false);
  });
});
