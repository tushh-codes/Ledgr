import { API_ROUTE_PATTERNS } from '@ledgr/shared';
import { Router } from 'express';
import { getHealth } from './health.controller.js';

export const healthRouter = Router();

healthRouter.get(API_ROUTE_PATTERNS.HEALTH, getHealth);
