import { z } from 'zod';

const bool = z.preprocess(
  (v) => (v === undefined ? undefined : v === 'true' || v === '1'),
  z.boolean(),
);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3333),
  API_PUBLIC_URL: z.url().default('http://localhost:3333'),
  WEB_URL: z.url().default('http://localhost:5173'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  /** Built web app served by the API itself (single-container deploy). Empty = API only. */
  WEB_DIST_DIR: z.string().optional(),
  /** Header with the client address set by the hosting edge (Railway: x-real-ip). */
  CLIENT_IP_HEADER: z.string().optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgres://filametris:filametris@localhost:5432/filametris'),
  DATABASE_SSL: bool.default(false),
  DATABASE_LOGGING: bool.default(false),
  DATABASE_RUN_MIGRATIONS: bool.default(false),

  /** false closes the public sign-up (existing accounts keep working). */
  ALLOW_REGISTRATION: bool.default(true),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET precisa ter pelo menos 32 caracteres'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).default(30),
  COOKIE_SECURE: bool.default(false),
  COOKIE_DOMAIN: z.string().optional(),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().min(5).default(60),

  STORAGE_DRIVER: z.enum(['s3', 'local']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./uploads'),
  S3_ENDPOINT: z.string().optional(),
  S3_PUBLIC_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('filametris'),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_FORCE_PATH_STYLE: bool.default(true),
  FILE_URL_TTL_SECONDS: z.coerce.number().int().min(30).default(300),

  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().default(1025),
  SMTP_SECURE: bool.default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().default('Filametris <nao-responda@filametris.local>'),
  /** "json" only logs e-mails (tests/CI). */
  MAIL_TRANSPORT: z.enum(['smtp', 'json']).default('smtp'),

  /** Mercado Livre application (developers.mercadolivre.com.br). Empty = integration disabled. */
  ML_CLIENT_ID: z.string().optional(),
  ML_CLIENT_SECRET: z.string().optional(),
  ML_AUTH_URL: z.url().default('https://auth.mercadolivre.com.br'),
  ML_API_URL: z.url().default('https://api.mercadolibre.com'),

  /** Shopee application (open.shopee.com). Empty = integration disabled. */
  SHOPEE_PARTNER_ID: z.string().regex(/^\d*$/, 'SHOPEE_PARTNER_ID deve ter só números').optional(),
  SHOPEE_PARTNER_KEY: z.string().optional(),
  SHOPEE_AUTH_URL: z.url().default('https://open.shopee.com.br'),
  SHOPEE_API_URL: z.url().default('https://openplatform.shopee.com.br'),

  RATE_LIMIT_AUTH_MAX: z.coerce.number().int().min(1).default(20),
  RECURRENCE_HORIZON_DAYS: z.coerce.number().int().min(7).max(366).default(90),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join('.')}: ${i.message}`)
      .join('\n');
    throw new Error(`Variáveis de ambiente inválidas:\n${issues}`);
  }
  if (
    parsed.data.STORAGE_DRIVER === 's3' &&
    (!parsed.data.S3_ACCESS_KEY || !parsed.data.S3_SECRET_KEY)
  ) {
    throw new Error('STORAGE_DRIVER=s3 exige S3_ACCESS_KEY e S3_SECRET_KEY');
  }
  return parsed.data;
}

export const env = loadEnv();
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';
