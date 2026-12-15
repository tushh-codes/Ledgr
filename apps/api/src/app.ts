import {
  API_ERROR_CODES,
  API_LIMITS,
  API_ROUTE_PATTERNS,
  HTTP_STATUS,
  type ApiErrorResponse,
} from '@ledgr/shared';
import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { DEFAULT_CORS_ORIGINS, LOG_LEVELS, LOGGER_REDACT_PATHS } from './config/constants.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { exportsRouter } from './modules/exports/exports.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { importsRouter } from './modules/imports/imports.routes.js';
import { invitesRouter } from './modules/invites/invites.routes.js';
import { meRouter } from './modules/me/me.routes.js';

export interface AppOptions {
  corsOrigins?: string;
  nodeEnv?: string;
}

function parseCorsAllowList(rawOrigins: string): string[] {
  return rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Builds and exports the configured Express 5 application without binding a port.
 */
export function createApp(options: AppOptions = {}): Express {
  const app = express();
  const nodeEnv = options.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const allowedOrigins = parseCorsAllowList(
    options.corsOrigins ?? process.env.CORS_ORIGINS ?? DEFAULT_CORS_ORIGINS,
  );

  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    }),
  );
  app.use(
    pinoHttp({
      level: nodeEnv === 'test' ? LOG_LEVELS.SILENT : LOG_LEVELS.INFO,
      redact: {
        paths: [...LOGGER_REDACT_PATHS],
        censor: '[REDACTED]',
      },
    }),
  );
  app.use(express.json({ limit: API_LIMITS.JSON_BODY_LIMIT }));

  const rateLimitMessage: ApiErrorResponse = {
    error: {
      code: API_ERROR_CODES.RATE_LIMITED,
      message: 'Too many requests. Please try again shortly.',
    },
  };

  app.use(
    API_ROUTE_PATTERNS.API_BASE,
    rateLimit({
      windowMs: API_LIMITS.RATE_LIMIT_WINDOW_MS,
      limit: API_LIMITS.RATE_LIMIT_MAX_REQUESTS,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      message: rateLimitMessage,
    }),
  );

  app.use(healthRouter);
  app.use(meRouter);
  app.use(exportsRouter);
  app.use(invitesRouter);
  app.use(importsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
