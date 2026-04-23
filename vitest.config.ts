import { defineConfig } from 'vitest/config';
import path from 'node:path';

const commonEnv = {
  NEXTAUTH_SECRET: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
  NEXTAUTH_URL: 'http://localhost:3000',
  APP_URL: 'http://localhost:3000',
  SMTP_HOST: 'smtp.example.com',
  SMTP_PORT: '587',
  SMTP_USER: 'user',
  SMTP_PASS: 'pass',
  SMTP_FROM: 'noreply@lapizarrera.com',
  NODE_ENV: 'test' as const,
};

// Unit tests never touch Postgres, so we just need env.ts to parse — a
// placeholder URL is fine. Integration tests get the real URL from the
// testcontainers globalSetup.
const unitEnv = {
  ...commonEnv,
  DATABASE_URL: 'postgresql://u:p@localhost:5432/placeholder',
};

// Two projects so the unit suite parallelises freely while integration still
// serialises around the shared testcontainers Postgres. `npm test` runs both;
// target one directly via `npx vitest --project unit` or `--project integration`.
export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  test: {
    projects: [
      {
        resolve: {
          alias: { '@': path.resolve(__dirname, 'src') },
        },
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
          testTimeout: 10_000,
          env: unitEnv,
        },
      },
      {
        resolve: {
          alias: { '@': path.resolve(__dirname, 'src') },
        },
        test: {
          name: 'integration',
          environment: 'node',
          include: ['tests/integration/**/*.test.ts'],
          globalSetup: ['tests/global-setup.ts'],
          setupFiles: ['tests/setup.ts'],
          testTimeout: 30_000,
          // Integration tests share the same testcontainers Postgres; running
          // files in parallel races on user/admin-action rows.
          fileParallelism: false,
          env: commonEnv,
        },
      },
    ],
  },
});
