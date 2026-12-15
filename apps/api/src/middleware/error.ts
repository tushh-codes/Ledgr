import {
  API_ERROR_CODES,
  HTTP_STATUS,
  type ApiErrorCode,
  type ApiErrorResponse,
  type HttpStatusCode,
} from '@ledgr/shared';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  readonly statusCode: HttpStatusCode;
  readonly code: ApiErrorCode;
  readonly details?: ReadonlyArray<{ path: string; message: string }>;

  constructor(
    statusCode: HttpStatusCode,
    code: ApiErrorCode,
    message: string,
    details?: ReadonlyArray<{ path: string; message: string }>,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.name = 'AppError';
  }
}

/**
 * Fallback middleware for unmatched routes.
 */
export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(HTTP_STATUS.NOT_FOUND, API_ERROR_CODES.NOT_FOUND, 'Route not found'));
}

/**
 * Central Express 5 error handler producing consistent API error payloads.
 */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    const payload: ApiErrorResponse = {
      error: {
        code: API_ERROR_CODES.VALIDATION_ERROR,
        message: 'Request validation failed',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    };
    res.status(HTTP_STATUS.BAD_REQUEST).json(payload);
    return;
  }

  if (err instanceof AppError) {
    const payload: ApiErrorResponse = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: [...err.details] } : {}),
      },
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  req.log?.error({ err }, 'Unhandled API error');
  const payload: ApiErrorResponse = {
    error: {
      code: API_ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
    },
  };
  res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(payload);
}
