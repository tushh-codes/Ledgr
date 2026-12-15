import { API_ROUTE_PATTERNS, CreateInviteSchema } from '@ledgr/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { requireRole } from '../../middleware/workspace.js';
import { createInvite } from './invites.controller.js';

export const invitesRouter = Router();

invitesRouter.post(
  API_ROUTE_PATTERNS.WORKSPACE_INVITES,
  requireAuth,
  requireRole('owner'),
  validate({ body: CreateInviteSchema }),
  createInvite,
);
