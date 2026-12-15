import path from 'node:path';
import {
  API_ERROR_CODES,
  API_LIMITS,
  API_ROUTE_PATTERNS,
  HTTP_STATUS,
  ImportCommitRequestSchema,
} from '@ledgr/shared';
import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../../middleware/auth.js';
import { AppError } from '../../middleware/error.js';
import { validate } from '../../middleware/validate.js';
import { requireRole } from '../../middleware/workspace.js';
import { commitImport, previewImport } from './imports.controller.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: API_LIMITS.IMPORT_MAX_FILE_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext !== '.xlsx' && ext !== '.xls') {
      cb(
        new AppError(
          HTTP_STATUS.BAD_REQUEST,
          API_ERROR_CODES.VALIDATION_ERROR,
          'Only .xlsx and .xls Excel workbooks are allowed',
        ),
      );
      return;
    }
    cb(null, true);
  },
});

export const importsRouter = Router();

importsRouter.post(
  API_ROUTE_PATTERNS.WORKSPACE_IMPORTS_PREVIEW,
  requireAuth,
  requireRole('owner', 'admin'),
  upload.single('file'),
  previewImport,
);

importsRouter.post(
  API_ROUTE_PATTERNS.WORKSPACE_IMPORTS_COMMIT,
  requireAuth,
  requireRole('owner', 'admin'),
  validate({ body: ImportCommitRequestSchema }),
  commitImport,
);
