import { HTTP_STATUS, type HealthResponse } from '@ledgr/shared';
import type { Request, Response } from 'express';
import { API_SERVICE_NAME } from '../../config/constants.js';
import { getAdminClient } from '../../lib/admin.js';

export async function getHealth(_req: Request, res: Response): Promise<void> {
  let dbStatus: 'ok' | 'unconfigured' | 'error' = 'unconfigured';

  if (
    process.env.SUPABASE_URL &&
    process.env.SUPABASE_ANON_KEY &&
    process.env.SUPABASE_SERVICE_ROLE_KEY
  ) {
    try {
      const admin = getAdminClient();
      const { error } = await admin.from('workspaces').select('id', { head: true, count: 'exact' });
      dbStatus = error ? 'error' : 'ok';
    } catch {
      dbStatus = 'error';
    }
  }

  const payload: HealthResponse & { db: string } = {
    status: 'ok',
    service: API_SERVICE_NAME,
    timestamp: new Date().toISOString(),
    db: dbStatus,
  };
  res.status(HTTP_STATUS.OK).json(payload);
}
