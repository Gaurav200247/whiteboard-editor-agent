import { z } from 'zod';

// A pasted key often carries a stray space or line ending, which the provider then rejects as an unknown user.
const apiKey = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);

/** The only place that describes what an env var means and what it defaults to. */
const EnvSchema = z.object({
  PORT: z.coerce.number().default(4100),
  SERVER_PORT: z.coerce.number().optional(),
  CORS_ORIGINS: z.string().default('http://localhost:5174'),
  OPENROUTER_API_KEY: apiKey,
  INCEPTION_API_KEY: apiKey,
  INCEPTION_MODEL: z.string().default('mercury-2'),
  INCEPTION_MAX_TOKENS: z.coerce.number().default(4096),
  JEV_MODEL: z.string().default('typesafe/jev-1.14'),
  GIF_PROVIDER: z.enum(['none', 'stub', 'klipy', 'giphy']).default('none'),
  GIF_API_KEY: apiKey,
  TELEMETRY_ENABLED: z.enum(['true', 'false']).default('true'),
});

export interface Env {
  port: number;
  corsOrigins: string[];
  openrouterApiKey: string | undefined;
  inceptionApiKey: string | undefined;
  inceptionModel: string;
  inceptionMaxTokens: number;
  jevModel: string;
  gifProvider: 'none' | 'stub' | 'klipy' | 'giphy';
  gifApiKey: string | undefined;
  telemetryEnabled: boolean;
}

/** Throws before the app boots on a bad env. */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  const e = result.data;
  return {
    port: e.SERVER_PORT ?? e.PORT,
    corsOrigins: e.CORS_ORIGINS.split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    openrouterApiKey: e.OPENROUTER_API_KEY,
    inceptionApiKey: e.INCEPTION_API_KEY,
    inceptionModel: e.INCEPTION_MODEL,
    inceptionMaxTokens: e.INCEPTION_MAX_TOKENS,
    jevModel: e.JEV_MODEL,
    gifProvider: e.GIF_PROVIDER,
    gifApiKey: e.GIF_API_KEY,
    telemetryEnabled: e.TELEMETRY_ENABLED === 'true',
  };
}
