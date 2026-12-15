import { API_ERROR_CODES, API_ROUTES, HTTP_STATUS } from '@ledgr/shared';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { parseWorkbookPreview } from '../src/modules/imports/imports.service.js';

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

describe('Imports service & API', () => {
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

    const mismatchIssues = rows[2]?.issues.map((i) => i.code) ?? [];
    expect(mismatchIssues).toContain('OUT_OF_ORDER_DATE');
    expect(mismatchIssues).toContain('CLOSING_MISMATCH');

    expect(rows[3]?.isTotalsRow).toBe(true);
    expect(rows[3]?.issues.map((i) => i.code)).toContain('TOTAL_ROW_IGNORED');

    expect(rows[4]?.issues.map((i) => i.code)).toContain('INVALID_AMOUNT');
  });

  it('blocks staff from previewing imports (403)', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: USER_ID, email: 'staff@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation(() => makeRoleLookup('staff'));

    const buffer = await buildProblematicWorkbookBuffer();
    const res = await request(app)
      .post(API_ROUTES.IMPORTS_PREVIEW(WORKSPACE_ID))
      .set('Authorization', 'Bearer token')
      .attach('file', buffer, 'fixture.xlsx');

    expect(res.status).toBe(HTTP_STATUS.FORBIDDEN);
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
    expect(API_ERROR_CODES.VALIDATION_ERROR).toBe('VALIDATION_ERROR');
  });
});
