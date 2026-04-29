import { describe, it, expect } from 'vitest';
import { profileSchema, changePasswordSchema } from '@/features/account/schema';

describe('profileSchema', () => {
  it('accepts a valid profile', () => {
    expect(
      profileSchema.safeParse({
        name: 'María López',
        phone: '600111222',
        address: 'Calle del Pino 14',
        notifyOnNewListing: true,
      }).success,
    ).toBe(true);
  });

  it('accepts an empty address', () => {
    const r = profileSchema.safeParse({ name: 'X', phone: '1', address: '', notifyOnNewListing: true });
    expect(r.success).toBe(true);
  });

  it('rejects missing name', () => {
    expect(
      profileSchema.safeParse({ name: '', phone: '1', address: '', notifyOnNewListing: true }).success,
    ).toBe(false);
  });
});

describe('changePasswordSchema', () => {
  it('accepts a valid change', () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'whatever1',
        newPassword: 'brandnew-pass',
      }).success,
    ).toBe(true);
  });

  it('rejects a short new password', () => {
    const r = changePasswordSchema.safeParse({
      currentPassword: 'whatever1',
      newPassword: 'short',
    });
    expect(r.success).toBe(false);
  });

  it('requires a non-empty current password', () => {
    const r = changePasswordSchema.safeParse({
      currentPassword: '',
      newPassword: 'brandnew-pass',
    });
    expect(r.success).toBe(false);
  });
});
