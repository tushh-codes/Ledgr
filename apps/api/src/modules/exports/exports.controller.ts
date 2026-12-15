import {
  API_ERROR_CODES,
  DayBookReportQuerySchema,
  ExportTransactionsQuerySchema,
  HTTP_STATUS,
  UuidSchema,
} from '@ledgr/shared';
import type { Request, Response } from 'express';
import { AppError } from '../../middleware/error.js';
import {
  buildDayBookPdfBuffer,
  buildDayBookWorkbookBuffer,
  buildPartyStatementPdfBuffer,
  buildTransactionsPdfBuffer,
  buildTransactionsWorkbookBuffer,
  fetchDayBookReportDataset,
  fetchPartyStatementDataset,
  fetchTransactionsExportDataset,
} from './exports.service.js';

const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PDF_CONTENT_TYPE = 'application/pdf';

export async function exportTransactions(req: Request, res: Response): Promise<void> {
  if (!req.supabase || !req.workspaceId) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      API_ERROR_CODES.UNAUTHORIZED,
      'Authentication required',
    );
  }

  const query = ExportTransactionsQuerySchema.parse(req.query);
  const dataset = await fetchTransactionsExportDataset(req.supabase, req.workspaceId, query);

  const fromLabel = query.from ?? 'all';
  const toLabel = query.to ?? 'all';
  const filename = `ledgr-transactions-${fromLabel}_to_${toLabel}.${query.format}`;

  if (query.format === 'pdf') {
    const buffer = await buildTransactionsPdfBuffer(dataset);
    res.setHeader('Content-Type', PDF_CONTENT_TYPE);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(HTTP_STATUS.OK).send(buffer);
    return;
  }

  const buffer = await buildTransactionsWorkbookBuffer(dataset);
  res.setHeader('Content-Type', XLSX_CONTENT_TYPE);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(HTTP_STATUS.OK).send(buffer);
}

export async function exportDayBook(req: Request, res: Response): Promise<void> {
  if (!req.supabase || !req.workspaceId) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      API_ERROR_CODES.UNAUTHORIZED,
      'Authentication required',
    );
  }

  const query = DayBookReportQuerySchema.parse(req.query);
  const dataset = await fetchDayBookReportDataset(req.supabase, req.workspaceId, query);
  const filename = `ledgr-day-book-${query.date}.${query.format}`;

  if (query.format === 'pdf') {
    const buffer = await buildDayBookPdfBuffer(dataset);
    res.setHeader('Content-Type', PDF_CONTENT_TYPE);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(HTTP_STATUS.OK).send(buffer);
    return;
  }

  const buffer = await buildDayBookWorkbookBuffer(dataset);
  res.setHeader('Content-Type', XLSX_CONTENT_TYPE);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(HTTP_STATUS.OK).send(buffer);
}

export async function exportPartyStatement(req: Request, res: Response): Promise<void> {
  if (!req.supabase || !req.workspaceId) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      API_ERROR_CODES.UNAUTHORIZED,
      'Authentication required',
    );
  }

  const partyId = UuidSchema.parse(req.params.partyId);
  const dataset = await fetchPartyStatementDataset(req.supabase, req.workspaceId, partyId);
  const buffer = await buildPartyStatementPdfBuffer(dataset);
  const safeSlug = dataset.partyName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const filename = `ledgr-party-${safeSlug || 'statement'}.pdf`;

  res.setHeader('Content-Type', PDF_CONTENT_TYPE);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(HTTP_STATUS.OK).send(buffer);
}
