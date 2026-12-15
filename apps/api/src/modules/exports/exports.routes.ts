import {
  API_ROUTE_PATTERNS,
  DayBookReportQuerySchema,
  ExportTransactionsQuerySchema,
} from '@ledgr/shared';
import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { requireRole } from '../../middleware/workspace.js';
import { exportDayBook, exportPartyStatement, exportTransactions } from './exports.controller.js';

export const exportsRouter = Router();

exportsRouter.get(
  API_ROUTE_PATTERNS.WORKSPACE_EXPORTS_TRANSACTIONS,
  requireAuth,
  requireRole('owner', 'admin', 'viewer'),
  validate({ query: ExportTransactionsQuerySchema }),
  exportTransactions,
);

exportsRouter.get(
  API_ROUTE_PATTERNS.WORKSPACE_REPORTS_DAY_BOOK,
  requireAuth,
  requireRole('owner', 'admin', 'viewer'),
  validate({ query: DayBookReportQuerySchema }),
  exportDayBook,
);

exportsRouter.get(
  API_ROUTE_PATTERNS.WORKSPACE_REPORTS_PARTY_STATEMENT,
  requireAuth,
  requireRole('owner', 'admin', 'viewer'),
  exportPartyStatement,
);
