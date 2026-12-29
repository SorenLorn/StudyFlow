import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ERROR_CODES, type ErrorCode } from '@studyflow/contracts';
import type { Request, Response } from 'express';
import { AppException } from '../app-exception';

interface ErrorBody {
  code: ErrorCode | string;
  message: string;
  retryable: boolean;
  details?: Record<string, unknown>;
}

const STATUS_DEFAULTS: Record<number, { code: ErrorCode; message: string; retryable?: boolean }> = {
  [HttpStatus.BAD_REQUEST]: { code: ERROR_CODES.INVALID_ARGUMENT, message: 'Invalid request.' },
  [HttpStatus.UNAUTHORIZED]: {
    code: ERROR_CODES.UNAUTHENTICATED,
    message: 'Authentication required.',
  },
  [HttpStatus.FORBIDDEN]: {
    code: ERROR_CODES.FORBIDDEN,
    message: 'You do not have permission to perform this action.',
  },
  [HttpStatus.NOT_FOUND]: {
    code: ERROR_CODES.NOT_FOUND,
    message: 'The requested resource was not found.',
  },
  [HttpStatus.CONFLICT]: {
    code: ERROR_CODES.CONFLICT,
    message: 'The request conflicts with the current state of the resource.',
  },
  [HttpStatus.UNPROCESSABLE_ENTITY]: {
    code: ERROR_CODES.VALIDATION_FAILED,
    message: 'Request validation failed.',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    code: ERROR_CODES.RATE_LIMITED,
    message: 'Too many requests. Try again shortly.',
    retryable: true,
  },
  [HttpStatus.SERVICE_UNAVAILABLE]: {
    code: ERROR_CODES.DEPENDENCY_UNAVAILABLE,
    message: 'A required service is unavailable.',
    retryable: true,
  },
  [HttpStatus.INTERNAL_SERVER_ERROR]: {
    code: ERROR_CODES.INTERNAL_ERROR,
    message: 'Internal server error.',
  },
};

function errorFromHttpException(exception: HttpException): { status: number; body: ErrorBody } {
  const status = exception.getStatus();
  const defaults = STATUS_DEFAULTS[status] ?? {
    code: status >= 500 ? ERROR_CODES.INTERNAL_ERROR : ERROR_CODES.INVALID_ARGUMENT,
    message: status >= 500 ? 'Internal server error.' : 'Invalid request.',
  };
  return {
    status,
    body: {
      code: defaults.code,
      message: defaults.message,
      retryable: defaults.retryable ?? false,
    },
  };
}

/**
 * Serializes every thrown error into the unified error envelope:
 * `{ error: { code, message, retryable, details? }, meta: { requestId } }`.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();
    const requestId = request.requestId ?? '';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let body: ErrorBody = {
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error.',
      retryable: false,
    };

    if (exception instanceof AppException) {
      status = exception.getStatus();
      body = {
        code: exception.code,
        message: exception.message,
        retryable: exception.retryable,
        ...(exception.details ? { details: exception.details } : {}),
      };
    } else if (exception instanceof HttpException) {
      ({ status, body } = errorFromHttpException(exception));
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        body = {
          code: ERROR_CODES.CONFLICT,
          message: 'A resource with these values already exists.',
          retryable: false,
        };
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        body = {
          code: ERROR_CODES.NOT_FOUND,
          message: 'The requested resource was not found.',
          retryable: false,
        };
      }
    }

    if (status >= 500) {
      console.error(
        JSON.stringify({
          timestamp: new Date().toISOString(),
          level: 'error',
          service: 'api',
          requestId,
          message: exception instanceof Error ? exception.message : 'Unknown error',
          name: exception instanceof Error ? exception.name : typeof exception,
        })
      );
    }

    if (response.headersSent) return;
    response.status(status).json({
      error: body,
      meta: { requestId },
    });
  }
}
