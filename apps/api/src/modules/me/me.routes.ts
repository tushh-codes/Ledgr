import { API_ROUTE_PATTERNS } from '@ledgr/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { getMe } from './me.controller.js';

export const meRouter = Router();

meRouter.get(API_ROUTE_PATTERNS.ME, requireAuth, getMe);
