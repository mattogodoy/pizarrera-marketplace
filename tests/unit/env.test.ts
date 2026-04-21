import { describe, it, expect } from 'vitest';
import { loadEnv } from '@/lib/env';

describe('loadEnv', () => {
  it('parses valid env', () => {
    const env = loadEnv({
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      NEXTAUTH_SECRET: 'a'.repeat(32),
      NEXTAUTH_URL: 'http://localhost:3000',
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '587',
      SMTP_USER: 'user',
      SMTP_PASS: 'pass',
      SMTP_FROM: 'noreply@lapizarrera.com',
      APP_URL: 'http://localhost:3000',
    });
    expect(env.SMTP_PORT).toBe(587);
  });

  it('rejects a missing secret', () => {
    expect(() => loadEnv({ DATABASE_URL: 'x' } as unknown as NodeJS.ProcessEnv)).toThrow();
  });
});
