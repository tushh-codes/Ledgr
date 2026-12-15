import {
  API_ERROR_CODES,
  HTTP_STATUS,
  IMPORT_MAX_PREVIEW_ROWS,
  PAISE_PER_RUPEE,
  type Database,
  type ImportCommitRequest,
} from '@ledgr/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import ExcelJS from 'exceljs';
import { AppError } from '../../middleware/error.js';

export type ImportIssueSeverity = 'warning' | 'error';

export interface ImportRowIssue {
  code:
    | 'TOTAL_ROW_IGNORED'
    | 'WRONG_YEAR'
    | 'OUT_OF_ORDER_DATE'
    | 'POSSIBLE_DUPLICATE'
    | 'INVALID_AMOUNT'
    | 'CLOSING_MISMATCH';
  severity: ImportIssueSeverity;
  message: string;
  suggestedValue?: string;
}

export interface ParsedSheetPreview {
  sheetName: string;
  headerRowIndex: number;
  columns: string[];
  proposedMapping: {
    dateColumn: string | null;
    openingColumn: string | null;
    closingColumn: string | null;
    noteColumn: string | null;
    inColumns: string[];
    outColumns: string[];
  };
  rows: Array<{
    rowNumber: number;
    values: Record<string, string>;
    isoDate: string | null;
    isTotalsRow: boolean;
    issues: ImportRowIssue[];
  }>;
}

export interface WorkbookPreviewResult {
  filename: string;
  sheets: ParsedSheetPreview[];
}

function cellToPlainString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === 'object') {
    if ('result' in value && value.result !== undefined) {
      return cellToPlainString(value.result as ExcelJS.CellValue);
    }
    if ('text' in value && typeof value.text === 'string') {
      return value.text;
    }
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join('');
    }
  }
  return String(value).trim();
}

function parseFlexibleDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }

  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(trimmed);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  return null;
}

function parseAmountToPaiseSafe(raw: string): number | null {
  const cleaned = raw.trim().replaceAll(',', '').replaceAll('₹', '').replaceAll(' ', '');
  if (!cleaned) {
    return 0;
  }
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [w = '0', f = ''] = cleaned.split('.');
  const total = BigInt(w) * BigInt(PAISE_PER_RUPEE) + BigInt(f.padEnd(2, '0'));
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }
  return Number(total);
}

function detectTotalsRow(values: Record<string, string>): boolean {
  const textCells = Object.values(values).map((v) => v.toLowerCase().trim());
  return textCells.some(
    (text) =>
      text === 'total' || text === 'totals' || text === 'grand total' || text.startsWith('total '),
  );
}

function proposeColumns(columns: string[]) {
  const lower = columns.map((c) => ({ orig: c, low: c.toLowerCase() }));
  const findFirst = (patterns: string[]) =>
    lower.find((c) => patterns.some((p) => c.low.includes(p)))?.orig ?? null;

  const dateColumn = findFirst(['date', 'txn_date', 'day']);
  const openingColumn = findFirst(['opening', 'balens', 'open']);
  const closingColumn = findFirst(['closing', 'close']);
  const noteColumn = findFirst(['note', 'remark', 'desc', 'particular']);

  const inColumns = lower
    .filter((c) =>
      ['in', 'credit', 'receipt', 'md', 'upi', 'bank', 'sales'].some(
        (p) => c.low === p || c.low.includes(p),
      ),
    )
    .filter(
      (c) =>
        c.orig !== dateColumn &&
        c.orig !== openingColumn &&
        c.orig !== closingColumn &&
        c.orig !== noteColumn,
    )
    .map((c) => c.orig);

  const outColumns = lower
    .filter((c) =>
      ['out', 'debit', 'expense', 'kharch', 'khrcha', 'rd', 'payout'].some(
        (p) => c.low === p || c.low.includes(p),
      ),
    )
    .filter(
      (c) =>
        c.orig !== dateColumn &&
        c.orig !== openingColumn &&
        c.orig !== closingColumn &&
        c.orig !== noteColumn &&
        !inColumns.includes(c.orig),
    )
    .map((c) => c.orig);

  return { dateColumn, openingColumn, closingColumn, noteColumn, inColumns, outColumns };
}

export async function parseWorkbookPreview(
  buffer: Buffer,
  filename: string,
): Promise<WorkbookPreviewResult> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  } catch {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      API_ERROR_CODES.VALIDATION_ERROR,
      'Could not read Excel workbook. Please upload a valid .xlsx file.',
    );
  }

  const sheets: ParsedSheetPreview[] = [];

  for (const worksheet of workbook.worksheets) {
    const rawRows: Array<{ rowNumber: number; cells: string[] }> = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rawRows.length >= IMPORT_MAX_PREVIEW_ROWS) {
        return;
      }
      const values = Array.isArray(row.values) ? row.values.slice(1) : [];
      const cells = values.map((v) => cellToPlainString(v as ExcelJS.CellValue));
      if (cells.some((c) => c !== '')) {
        rawRows.push({ rowNumber, cells });
      }
    });

    if (rawRows.length === 0) {
      continue;
    }

    const headerRow = rawRows[0];
    if (!headerRow) continue;

    const colCount = Math.max(...rawRows.map((r) => r.cells.length));
    const columns = Array.from({ length: colCount }, (_, idx) => {
      const rawName = headerRow.cells[idx]?.trim();
      return rawName || `Column_${idx + 1}`;
    });

    const proposed = proposeColumns(columns);
    const dataRows = rawRows.slice(1);

    // Determine dominant year across valid dates for wrong-year detection.
    const yearCounts = new Map<number, number>();
    for (const r of dataRows) {
      const idx = proposed.dateColumn ? columns.indexOf(proposed.dateColumn) : -1;
      const parsedDate = idx >= 0 ? parseFlexibleDate(r.cells[idx] ?? '') : null;
      if (parsedDate) {
        const y = Number(parsedDate.slice(0, 4));
        yearCounts.set(y, (yearCounts.get(y) ?? 0) + 1);
      }
    }
    const dominantYear =
      Array.from(yearCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    let prevDate: string | null = null;
    let prevNumericSignature: string | null = null;

    const previewRows: ParsedSheetPreview['rows'] = dataRows.map((r) => {
      const values: Record<string, string> = {};
      columns.forEach((colName, idx) => {
        values[colName] = r.cells[idx] ?? '';
      });

      const issues: ImportRowIssue[] = [];
      const isTotalsRow = detectTotalsRow(values);
      if (isTotalsRow) {
        issues.push({
          code: 'TOTAL_ROW_IGNORED',
          severity: 'warning',
          message: 'Detected totals summary row; it will be skipped on import.',
        });
        return {
          rowNumber: r.rowNumber,
          values,
          isoDate: null,
          isTotalsRow: true,
          issues,
        };
      }

      const rawDate = proposed.dateColumn ? (values[proposed.dateColumn] ?? '') : '';
      const isoDate = parseFlexibleDate(rawDate);
      const isWrongYear =
        isoDate !== null && dominantYear !== null && Number(isoDate.slice(0, 4)) !== dominantYear;

      if (isoDate && isWrongYear && dominantYear !== null) {
        const rowYear = Number(isoDate.slice(0, 4));
        issues.push({
          code: 'WRONG_YEAR',
          severity: 'warning',
          message: `Date year ${rowYear} differs from sheet year ${dominantYear}.`,
          suggestedValue: `${dominantYear}${isoDate.slice(4)}`,
        });
      }

      if (isoDate && !isWrongYear && prevDate && isoDate < prevDate) {
        issues.push({
          code: 'OUT_OF_ORDER_DATE',
          severity: 'warning',
          message: `Date ${isoDate} appears after ${prevDate}.`,
        });
      }
      if (isoDate && !isWrongYear) {
        prevDate = isoDate;
      }

      // Check numeric columns + closing balance reconciliation.
      let totalInPaise = 0;
      let totalOutPaise = 0;
      let hasAmountError = false;
      const sigParts: string[] = [];

      for (const col of proposed.inColumns) {
        const rawVal = values[col] ?? '';
        const parsed = parseAmountToPaiseSafe(rawVal);
        if (parsed === null) {
          hasAmountError = true;
          issues.push({
            code: 'INVALID_AMOUNT',
            severity: 'error',
            message: `Column "${col}" has invalid or negative amount "${rawVal}".`,
          });
        } else {
          totalInPaise += parsed;
          sigParts.push(`${col}:${parsed}`);
        }
      }

      for (const col of proposed.outColumns) {
        const rawVal = values[col] ?? '';
        const parsed = parseAmountToPaiseSafe(rawVal);
        if (parsed === null) {
          hasAmountError = true;
          issues.push({
            code: 'INVALID_AMOUNT',
            severity: 'error',
            message: `Column "${col}" has invalid or negative amount "${rawVal}".`,
          });
        } else {
          totalOutPaise += parsed;
          sigParts.push(`${col}:${parsed}`);
        }
      }

      const sig = sigParts.join('|');
      if (sig && (totalInPaise > 0 || totalOutPaise > 0) && sig === prevNumericSignature) {
        issues.push({
          code: 'POSSIBLE_DUPLICATE',
          severity: 'warning',
          message: 'Amounts match the previous row identically (possible copy-paste duplicate).',
        });
      }
      if (sig && (totalInPaise > 0 || totalOutPaise > 0)) {
        prevNumericSignature = sig;
      }

      if (!hasAmountError && proposed.openingColumn && proposed.closingColumn) {
        const openingPaise = parseAmountToPaiseSafe(values[proposed.openingColumn] ?? '');
        const closingPaise = parseAmountToPaiseSafe(values[proposed.closingColumn] ?? '');
        if (openingPaise !== null && closingPaise !== null) {
          const expectedClosing = openingPaise + totalInPaise - totalOutPaise;
          if (expectedClosing !== closingPaise) {
            issues.push({
              code: 'CLOSING_MISMATCH',
              severity: 'warning',
              message: `Sheet closing (${(closingPaise / PAISE_PER_RUPEE).toFixed(2)}) differs from computed (${(expectedClosing / PAISE_PER_RUPEE).toFixed(2)}).`,
            });
          }
        }
      }

      return {
        rowNumber: r.rowNumber,
        values,
        isoDate,
        isTotalsRow: false,
        issues,
      };
    });

    sheets.push({
      sheetName: worksheet.name,
      headerRowIndex: headerRow.rowNumber,
      columns,
      proposedMapping: proposed,
      rows: previewRows,
    });
  }

  return { filename, sheets };
}

export async function commitExcelImport(
  supabase: SupabaseClient<Database>,
  workspaceId: string,
  payload: ImportCommitRequest,
): Promise<{ batchId: string; insertedCount: number }> {
  const { data, error } = await supabase.rpc('commit_excel_import', {
    p_workspace_id: workspaceId,
    p_filename: payload.filename,
    p_rows: payload.rows,
  });

  if (error || !data) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      API_ERROR_CODES.VALIDATION_ERROR,
      error?.message ?? 'Failed to commit Excel import',
    );
  }

  return { batchId: data, insertedCount: payload.rows.length };
}
