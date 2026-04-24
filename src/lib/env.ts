import { z } from 'zod';

const Schema = z.object({
  DATABASE_URL: z.string().url(),
  NEXTAUTH_SECRET: z.string().min(32),
  NEXTAUTH_URL: z.string().url(),
  APP_URL: z.string().url(),
  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().positive(),
  SMTP_USER: z.string().min(1),
  SMTP_PASS: z.string().min(1),
  // Accepts either a bare email ("noreply@example.com") or an RFC 5322
  // name-plus-address form ("La Pizarrera <noreply@example.com>").
  // Nodemailer parses both natively.
  SMTP_FROM: z
    .string()
    .min(1)
    .refine(
      (v) =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ||
        /^.+<[^\s@]+@[^\s@]+\.[^\s@]+>$/.test(v),
      { message: 'Debe ser un email o "Nombre <email>"' },
    ),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

export type Env = z.infer<typeof Schema>;

export function loadEnv(src: NodeJS.ProcessEnv = process.env): Env {
  return Schema.parse(src);
}

// During `next build` the app is compiled without a real .env (the Dockerfile
// runs `npm run build` before any env_file is mounted). Skip validation in
// that phase — loadEnv() still runs at request time, so bad runtime config
// still fails loud.
const skipValidation =
  !!process.env.SKIP_ENV_VALIDATION ||
  process.env.NEXT_PHASE === 'phase-production-build';

export const env: Env = skipValidation
  ? (process.env as unknown as Env)
  : loadEnv();
