import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/bootstrap';
import { APP_CONFIG, loadAppConfig } from '../src/config/app-config';

describe('auth rate limiting (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(APP_CONFIG)
      .useValue({
        ...loadAppConfig(),
        authRateLimit: { max: 3, windowSeconds: 60 },
      })
      .compile();
    app = moduleRef.createNestApplication<NestExpressApplication>();
    configureApp(app);
    app.getHttpAdapter().getInstance().set('trust proxy', true);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 429 RATE_LIMITED with Retry-After after repeated login attempts', async () => {
    const ip = `203.0.113.${(Date.now() % 200) + 1}`;
    const credentials = { email: 'nobody@example.test', password: 'wrong-password' };

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .set('X-Forwarded-For', ip)
        .send(credentials)
        .expect(401);
    }

    const limited = await request(app.getHttpServer())
      .post('/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send(credentials)
      .expect(429);
    expect(limited.body.error).toMatchObject({ code: 'RATE_LIMITED', retryable: true });
    expect(limited.body.meta.requestId).toBeDefined();
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);

    // Separate buckets: the register endpoint is not limited by the login bucket.
    await request(app.getHttpServer())
      .post('/v1/auth/register')
      .set('X-Forwarded-For', ip)
      .send({ email: 'not-an-email', password: 'short' })
      .expect(422);
  });
});
