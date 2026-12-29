import { Global, Inject, Module } from '@nestjs/common';

export const APP_CONFIG = Symbol('APP_CONFIG');

export interface AppConfig {
  nodeEnv: string;
  host: string;
  port: number;
  corsOrigins: string[];
  database: {
    url: string;
  };
  session: {
    cookieName: string;
    ttlMs: number;
    secure: boolean;
  };
  ai: {
    serviceUrl: string;
    internalToken: string;
    timeoutMs: number;
  };
  storage: {
    endpoint: string;
    region: string;
    accessKeyId: string;
    secretAccessKey: string;
    bucket: string;
    forcePathStyle: boolean;
    uploadUrlTtlSeconds: number;
  };
}

const DEFAULT_DATABASE_URL = 'postgresql://studyflow:studyflow_dev@localhost:5433/studyflow';
const DEFAULT_SESSION_TTL_DAYS = 30;

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Loads application configuration from the environment. Defaults mirror
 * `.env.example` so local development works without a `.env` file.
 */
export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = env.NODE_ENV ?? 'development';
  const corsOrigins = (env.CORS_ORIGINS ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
  const ttlDays = parsePositiveInt(env.SESSION_TTL_DAYS, DEFAULT_SESSION_TTL_DAYS);

  return {
    nodeEnv,
    host: env.API_HOST ?? '0.0.0.0',
    port: parsePositiveInt(env.API_PORT, 3001),
    corsOrigins,
    database: {
      url: env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
    },
    session: {
      cookieName: env.SESSION_COOKIE_NAME ?? 'studyflow_session',
      ttlMs: ttlDays * 24 * 60 * 60 * 1000,
      secure: nodeEnv === 'production',
    },
    ai: {
      serviceUrl: (env.AI_SERVICE_URL ?? 'http://localhost:8000').replace(/\/+$/, ''),
      internalToken: env.INTERNAL_SERVICE_TOKEN ?? 'change-me-dev-internal-token',
      timeoutMs: parsePositiveInt(env.AI_SERVICE_TIMEOUT_MS, 30000),
    },
    storage: {
      endpoint: env.S3_ENDPOINT ?? 'http://localhost:9000',
      region: env.S3_REGION ?? 'us-east-1',
      accessKeyId: env.S3_ACCESS_KEY ?? 'studyflow',
      secretAccessKey: env.S3_SECRET_KEY ?? 'studyflow_dev_minio',
      bucket: env.S3_BUCKET ?? 'studyflow-files',
      forcePathStyle: (env.S3_FORCE_PATH_STYLE ?? 'true').toLowerCase() !== 'false',
      uploadUrlTtlSeconds: parsePositiveInt(env.S3_UPLOAD_URL_TTL_SECONDS, 900),
    },
  };
}

export function InjectAppConfig(): ParameterDecorator {
  return Inject(APP_CONFIG);
}

@Global()
@Module({
  providers: [
    {
      provide: APP_CONFIG,
      useFactory: () => loadAppConfig(),
    },
  ],
  exports: [APP_CONFIG],
})
export class AppConfigModule {}
