import { API_ERROR_CODES, HTTP_STATUS } from '@ledgr/shared';
import type { NextFunction, Request, Response } from 'express';
import { BEARER_PREFIX } from '../config/constants.js';
import { createUserClient } from '../lib/supabase.js';
import { AppError } from './error.js';

/**
 * Verifies the Bearer JWT via Supabase Auth and attaches req.user and req.supabase.
 */
export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith(BEARER_PREFIX)) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      API_ERROR_CODES.UNAUTHORIZED,
      'Missing or invalid authorization header',
    );
  }

  const token = header.slice(BEARER_PREFIX.length).trim();
  if (!token) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      API_ERROR_CODES.UNAUTHORIZED,
      'Missing bearer token',
    );
  }

  const supabase = createUserClient(token);
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      API_ERROR_CODES.UNAUTHORIZED,
      'Invalid or expired session token',
    );
  }

  req.user = data.user;
  req.accessToken = token;
  req.supabase = supabase;
  next();
}
