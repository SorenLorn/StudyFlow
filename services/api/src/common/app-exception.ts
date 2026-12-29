import { HttpException } from '@nestjs/common';
import type { ErrorCode } from '@studyflow/contracts';

export interface AppExceptionOptions {
  retryable?: boolean;
  details?: Record<string, unknown>;
}

/**
 * Application-level exception carrying the error contract fields
 * (`code`, `retryable`, `details`) that the global filter serializes.
 */
export class AppException extends HttpException {
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly details?: Record<string, unknown>;

  constructor(code: ErrorCode, message: string, status: number, options: AppExceptionOptions = {}) {
    super(
      {
        code,
        message,
        retryable: options.retryable ?? false,
        ...(options.details ? { details: options.details } : {}),
      },
      status
    );
    this.code = code;
    this.retryable = options.retryable ?? false;
    this.details = options.details;
  }
}
