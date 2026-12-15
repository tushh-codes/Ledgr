import { API_ERROR_CODES, HTTP_STATUS, ImportCommitRequestSchema } from '@ledgr/shared';
import type { Request, Response } from 'express';
import { AppError } from '../../middleware/error.js';
import { commitExcelImport, parseWorkbookPreview } from './imports.service.js';

export async function previewImport(req: Request, res: Response): Promise<void> {
  if (!req.file) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      API_ERROR_CODES.VALIDATION_ERROR,
      'Excel file upload is required (field name: file)',
    );
  }

  const preview = await parseWorkbookPreview(req.file.buffer, req.file.originalname);
  res.status(HTTP_STATUS.OK).json(preview);
}

export async function commitImport(req: Request, res: Response): Promise<void> {
  if (!req.supabase || !req.workspaceId) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      API_ERROR_CODES.UNAUTHORIZED,
      'Authentication required',
    );
  }

  const payload = ImportCommitRequestSchema.parse(req.body);
  const result = await commitExcelImport(req.supabase, req.workspaceId, payload);
  res.status(HTTP_STATUS.CREATED).json(result);
}
