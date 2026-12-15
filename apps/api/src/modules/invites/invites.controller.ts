import { API_ERROR_CODES, CreateInviteSchema, HTTP_STATUS } from '@ledgr/shared';
import type { Request, Response } from 'express';
import { DEFAULT_CORS_ORIGINS } from '../../config/constants.js';
import { AppError } from '../../middleware/error.js';
import { createWorkspaceInvite } from './invites.service.js';

export async function createInvite(req: Request, res: Response): Promise<void> {
  if (!req.user || !req.workspaceId) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      API_ERROR_CODES.UNAUTHORIZED,
      'Authentication required',
    );
  }

  const body = CreateInviteSchema.parse(req.body);
  const webOrigin = process.env.CORS_ORIGINS ?? DEFAULT_CORS_ORIGINS;
  const result = await createWorkspaceInvite(req.workspaceId, req.user.id, body, webOrigin);

  res.status(HTTP_STATUS.CREATED).json(result);
}
