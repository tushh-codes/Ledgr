import { API_ERROR_CODES, HTTP_STATUS, UuidSchema, type WorkspaceRole } from '@ledgr/shared';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from './error.js';

/**
 * Ensures the authenticated user belongs to :wid and holds one of the permitted roles.
 * Uses req.supabase so Postgres RLS remains the authoritative boundary.
 */
export function requireRole(...allowedRoles: WorkspaceRole[]): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user || !req.supabase) {
      throw new AppError(
        HTTP_STATUS.UNAUTHORIZED,
        API_ERROR_CODES.UNAUTHORIZED,
        'Authentication required',
      );
    }

    const parsedId = UuidSchema.safeParse(req.params.wid);
    if (!parsedId.success) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        API_ERROR_CODES.VALIDATION_ERROR,
        'Invalid workspace ID',
      );
    }

    const workspaceId = parsedId.data;
    const { data, error } = await req.supabase
      .from('workspace_members')
      .select('role')
      .eq('workspace_id', workspaceId)
      .eq('user_id', req.user.id)
      .maybeSingle();

    if (error) {
      throw new AppError(
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        API_ERROR_CODES.INTERNAL_ERROR,
        'Failed to verify workspace membership',
      );
    }

    const role = data?.role as WorkspaceRole | undefined;
    if (!role || (allowedRoles.length > 0 && !allowedRoles.includes(role))) {
      throw new AppError(
        HTTP_STATUS.FORBIDDEN,
        API_ERROR_CODES.FORBIDDEN,
        'Insufficient workspace permissions',
      );
    }

    req.workspaceId = workspaceId;
    req.workspaceRole = role;
    next();
  };
}
