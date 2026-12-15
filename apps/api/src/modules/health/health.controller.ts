import { HTTP_STATUS, type HealthResponse } from '@ledgr/shared';
import type { Request, Response } from 'express';
import { API_SERVICE_NAME } from '../../config/constants.js';

export function getHealth(_req: Request, res: Response): void {
  const payload: HealthResponse = {
    status: 'ok',
    service: API_SERVICE_NAME,
    timestamp: new Date().toISOString(),
  };
  res.status(HTTP_STATUS.OK).json(payload);
}
