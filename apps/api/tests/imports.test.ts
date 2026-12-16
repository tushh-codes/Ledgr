import { API_ERROR_CODES, API_ROUTES, HTTP_STATUS } from '@ledgr/shared';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { commitExcelImport, parseWorkbookPreview } from '../src/modules/imports/imports.service.js';

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock('../src/lib/supabase.js', () => ({
  createUserClient: () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
    rpc: mockRpc,
  }),
}));

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const ACCOUNT_ID = '33333333-3333-4333-8333-333333333333';

function makeRoleLookup(role: string) {
  return {
    select: () => ({
      eq: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: { role }, error: null }),
        }),
      }),
    }),
  };
}

async function buildProblematicWorkbookBuffer(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Daily');
  sheet.addRow(['Date', 'Opening', 'Sales In', 'Expense Out', 'Closing', 'Note']);
  sheet.addRow(['2026-12-10', 1000, 500, 200, 1300, 'Normal day']);
  sheet.addRow(['2025-12-11', 1300, 500, 200, 1600, 'Wrong year & duplicate figures']);
  sheet.addRow(['2026-12-09', 1600, 100, 50, 9999, 'Out of order & closing mismatch']);
  sheet.addRow(['Total', '', 1100, 450, '', 'Misplaced totals row']);
  sheet.addRow(['2026-12-12', 1650, -50, 0, 1600, 'Negative amount']);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

async function buildMultiFormatWorkbookBuffer(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet('EmptySheet');
  const dataSheet = wb.addWorksheet('CashBook');
  dataSheet.addRow([
    'Txn Date',
    'Opening Bal',
    'UPI Receipt',
    'Credit Card',
    'Expense Payout',
    'Closing',
    'Remark',
  ]);
  dataSheet.addRow([
    new Date('2026-12-01T00:00:00Z'),
    '₹1,000.00',
    { formula: '500', result: 500 },
    '₹ 250.50',
    '100',
    '1,650.50',
    { richText: [{ text: 'Morning ' }, { text: 'Sales' }] },
  ]);
  dataSheet.addRow([
    '02/12/2026',
    '1650.50',
    '300',
    '',
    '50',
    '1900.50',
    { text: 'Day 2', hyperlink: 'https://example.com' },
  ]);
  dataSheet.addRow(['03-12-26', '1900.50', '0', '100', '0', '2000.50', 'Short year format']);
  dataSheet.addRow(['Grand Total', '', 800, 350.5, 150, '', '']);
  dataSheet.addRow(['2026-12-04', '', 'abc', '0', '0', '', 'Bad alpha amount']);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe('Imports service & API (deep edge cases & integration)', () => {
  const app = createApp({ corsOrigins: 'http://localhost:5173', nodeEnv: 'test' });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('detects wrong year, out-of-order date, duplicate, closing mismatch, totals row, and negative amount', async () => {
    const buffer = await buildProblematicWorkbookBuffer();
    const preview = await parseWorkbookPreview(buffer, 'fixture.xlsx');

    expect(preview.sheets).toHaveLength(1);
    const rows = preview.sheets[0]?.rows ?? [];
    expect(rows).toHaveLength(5);

    const wrongYearIssues = rows[1]?.issues.map((i) => i.code) ?? [];
    expect(wrongYearIssues).toContain('WRONG_YEAR');
    expect(wrongYearIssues).toContain('POSSIBLE_DUPLICATE');
    expect(rows[1]?.issues.find((i) => i.code === 'WRONG_YEAR')?.suggestedValue).toBe('2026-12-11');

    const mismatchIssues = rows[2]?.issues.map((i) => i.code) ?? [];
    expect(mismatchIssues).toContain('OUT_OF_ORDER_DATE');
    expect(mismatchIssues).toContain('CLOSING_MISMATCH');

    expect(rows[3]?.isTotalsRow).toBe(true);
    expect(rows[3]?.issues.map((i) => i.code)).toContain('TOTAL_ROW_IGNORED');

    expect(rows[4]?.issues.map((i) => i.code)).toContain('INVALID_AMOUNT');
  });

  it('parses Date objects, DD/MM/YYYY, DD-MM-YY, formula results, richText, hyperlinks, INR symbols, and skips empty sheets', async () => {
    const buffer = await buildMultiFormatWorkbookBuffer();
    const preview = await parseWorkbookPreview(buffer, 'multi.xlsx');

    expect(preview.sheets).toHaveLength(1);
    const sheet = preview.sheets[0]!;
    expect(sheet.sheetName).toBe('CashBook');
    expect(sheet.proposedMapping.dateColumn).toBe('Txn Date');
    expect(sheet.proposedMapping.inColumns).toContain('UPI Receipt');
    expect(sheet.proposedMapping.inColumns).toContain('Credit Card');
    expect(sheet.proposedMapping.outColumns).toContain('Expense Payout');

    expect(sheet.rows[0]?.isoDate).toBe('2026-12-01');
    expect(sheet.rows[0]?.values.Remark).toBe('Morning Sales');
    expect(sheet.rows[0]?.issues).toHaveLength(0);

    expect(sheet.rows[1]?.isoDate).toBe('2026-12-02');
    expect(sheet.rows[1]?.values.Remark).toBe('Day 2');
    expect(sheet.rows[1]?.issues).toHaveLength(0);

    expect(sheet.rows[2]?.isoDate).toBe('2026-12-03');
    expect(sheet.rows[2]?.issues).toHaveLength(0);

    expect(sheet.rows[3]?.isTotalsRow).toBe(true);
    expect(sheet.rows[4]?.issues.map((i) => i.code)).toContain('INVALID_AMOUNT');
  });

  it('rejects corrupt xlsx buffers with 400 VALIDATION_ERROR', async () => {
    await expect(
      parseWorkbookPreview(Buffer.from('not a valid zip or xlsx'), 'corrupt.xlsx'),
    ).rejects.toMatchObject({
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: API_ERROR_CODES.VALIDATION_ERROR,
    });
  });

  it('blocks non-privileged roles (staff & viewer) on preview and commit (403)', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID, email: 'staff@ledgr.test' } },
      error: null,
    });
    const buffer = await buildProblematicWorkbookBuffer();

    for (const role of ['staff', 'viewer']) {
      mockFrom.mockImplementation(() => makeRoleLookup(role));
      const pRes = await request(app)
        .post(API_ROUTES.IMPORTS_PREVIEW(WORKSPACE_ID))
        .set('Authorization', 'Bearer token')
        .attach('file', buffer, 'fixture.xlsx');
      expect(pRes.status).toBe(HTTP_STATUS.FORBIDDEN);

      const cRes = await request(app)
        .post(API_ROUTES.IMPORTS_COMMIT(WORKSPACE_ID))
        .set('Authorization', 'Bearer token')
        .send({ filename: 'fixture.xlsx', rows: [] });
      expect(cRes.status).toBe(HTTP_STATUS.FORBIDDEN);
    }
  });

  it('rejects missing file or disallowed extension (e.g. .csv) on preview upload (400)', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID, email: 'owner@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation(() => makeRoleLookup('owner'));

    const missingFileRes = await request(app)
      .post(API_ROUTES.IMPORTS_PREVIEW(WORKSPACE_ID))
      .set('Authorization', 'Bearer token');
    expect(missingFileRes.status).toBe(HTTP_STATUS.BAD_REQUEST);

    const csvRes = await request(app)
      .post(API_ROUTES.IMPORTS_PREVIEW(WORKSPACE_ID))
      .set('Authorization', 'Bearer token')
      .attach('file', Buffer.from('a,b\n1,2\n'), 'sheet.csv');
    expect(csvRes.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(csvRes.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);
  });

  it('validates commit payload strictly (400) and maps atomic RPC rejection to 400 VALIDATION_ERROR', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID, email: 'admin@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation(() => makeRoleLookup('admin'));

    const emptyRowsRes = await request(app)
      .post(API_ROUTES.IMPORTS_COMMIT(WORKSPACE_ID))
      .set('Authorization', 'Bearer token')
      .send({ filename: 'test.xlsx', rows: [] });
    expect(emptyRowsRes.status).toBe(HTTP_STATUS.BAD_REQUEST);

    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'Closed day lock' } });
    await expect(
      commitExcelImport({ rpc: mockRpc } as never, WORKSPACE_ID, {
        filename: 'test.xlsx',
        rows: [
          {
            txnDate: '2026-12-10',
            accountId: ACCOUNT_ID,
            direction: 'in',
            amountPaise: 500,
            note: 'Test',
          },
        ],
      }),
    ).rejects.toMatchObject({
      statusCode: HTTP_STATUS.BAD_REQUEST,
      code: API_ERROR_CODES.VALIDATION_ERROR,
      message: 'Closed day lock',
    });
  });

  it('allows owner to preview and commit Excel import atomically', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID, email: 'owner@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation(() => makeRoleLookup('owner'));
    mockRpc.mockResolvedValueOnce({
      data: '44444444-4444-4444-8444-444444444444',
      error: null,
    });

    const buffer = await buildProblematicWorkbookBuffer();
    const previewRes = await request(app)
      .post(API_ROUTES.IMPORTS_PREVIEW(WORKSPACE_ID))
      .set('Authorization', 'Bearer token')
      .attach('file', buffer, 'fixture.xlsx');

    expect(previewRes.status).toBe(HTTP_STATUS.OK);
    expect(previewRes.body.sheets[0].rows).toHaveLength(5);

    const commitRes = await request(app)
      .post(API_ROUTES.IMPORTS_COMMIT(WORKSPACE_ID))
      .set('Authorization', 'Bearer token')
      .send({
        filename: 'fixture.xlsx',
        rows: [
          {
            txnDate: '2026-12-10',
            accountId: ACCOUNT_ID,
            direction: 'in',
            amountPaise: 50_000,
            note: 'Normal day',
          },
        ],
      });

    expect(commitRes.status).toBe(HTTP_STATUS.CREATED);
    expect(commitRes.body.insertedCount).toBe(1);
    expect(commitRes.body.batchId).toBe('44444444-4444-4444-8444-444444444444');
  });
});
