export const API_SERVICE_NAME = 'ledgr-api';

export const DEFAULT_CORS_ORIGINS = 'http://localhost:5173';

export const BEARER_PREFIX = 'Bearer ';

export const LOGGER_REDACT_PATHS = ['req.headers.authorization', 'req.headers.cookie'] as const;

export const SHUTDOWN_SIGNALS: readonly NodeJS.Signals[] = ['SIGTERM', 'SIGINT'];

export const LOG_LEVELS = {
  SILENT: 'silent',
  INFO: 'info',
} as const;
