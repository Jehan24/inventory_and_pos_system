import { z } from 'zod';

/** Validated environment. The app refuses to boot if this fails. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('15m'),

  PAYMENT_MODE: z.enum(['simulation', 'live']).default('simulation'),
  PAYMONGO_SECRET_KEY: z.string().optional().default(''),
  PAYMONGO_WEBHOOK_SECRET: z.string().min(8).default('dev-webhook-secret'),
  SMS_MODE: z.enum(['simulation', 'live']).default('simulation'),
  SEMAPHORE_API_KEY: z.string().optional().default(''),
  SEMAPHORE_SENDER_NAME: z.string().optional().default(''),
  OPEN_FOOD_FACTS_BASE_URL: z.string().url().default('https://world.openfoodfacts.org'),

  PAYMENT_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  SMS_TIMEOUT_MS: z.coerce.number().int().positive().default(10000),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return parsed.data;
}
