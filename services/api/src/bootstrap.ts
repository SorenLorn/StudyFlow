import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ERROR_CODES } from '@studyflow/contracts';
import cookieParser from 'cookie-parser';
import { AppException } from './common/app-exception';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { EnvelopeInterceptor } from './common/interceptors/envelope.interceptor';
import { requestContextMiddleware } from './common/middleware/request-context.middleware';
import { flattenValidationErrors } from './common/validation';
import { APP_CONFIG, type AppConfig } from './config/app-config';

/**
 * Applies the cross-cutting HTTP configuration shared by `main.ts` and the
 * end-to-end tests: cookies, JSON body limit, `/v1` prefix, CORS, request
 * context, error envelope, success envelope, and validation.
 */
export function configureApp(app: NestExpressApplication): void {
  const config = app.get<AppConfig>(APP_CONFIG);

  app.use(cookieParser());
  app.useBodyParser('json', { limit: '2mb' });
  app.setGlobalPrefix('v1');
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    exposedHeaders: ['X-Request-Id'],
  });

  app.use(requestContextMiddleware);
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new EnvelopeInterceptor());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      exceptionFactory: (errors) =>
        new AppException(ERROR_CODES.VALIDATION_FAILED, 'Request validation failed.', 422, {
          details: { fields: flattenValidationErrors(errors) },
        }),
    })
  );
}
