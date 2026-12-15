import { API_ERROR_CODES, HTTP_STATUS, type MeResponse } from '@ledgr/shared';
import type { Request, Response } from 'express';
import { AppError } from '../../middleware/error.js';
import { listUserMemberships } from './me.service.js';

export async function getMe(req: Request, res: Response): Promise<void> {
  if (!req.user || !req.supabase) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      API_ERROR_CODES.UNAUTHORIZED,
      'Authentication required',
    );
  }

  const memberships = await listUserMemberships(req.supabase, req.user.id);
  const payload: MeResponse = {
    user: {
      id: req.user.id,
      email: req.user.email ?? null,
    },
    memberships,
  };

  res.status(HTTP_STATUS.OK).json(payload);
}
