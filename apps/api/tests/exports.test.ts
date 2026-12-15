import { API_ERROR_CODES, API_ROUTES, HTTP_STATUS } from '@ledgr/shared';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import {
  buildDayBookPdfBuffer,
  buildDayBookWorkbookBuffer,
  buildPartyStatementPdfBuffer,
  buildTransactionsPdfBuffer,
  buildTransactionsWorkbookBuffer,
  type DayBookExportDataset,
  type PartyStatementDataset,
  type TransactionsExportDataset,
} from '../src/modules/exports/exports.service.js';

const mockGetUser = vi.fn();
const mockFrom = vi.fn();

vi.mock('../src/lib/supabase.js', () => ({
  createUserClient: () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: mockFrom,
  }),
}));

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';

function makeQueryChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    gte: vi.fn(() => chain),
    lte: vi.fn(() => chain),
    lt: vi.fn(() => chain),
    order: vi.fn(() => chain),
    range: vi.fn(() => chain),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    single: vi.fn(() => Promise.resolve(result)),
    then: (
      onFulfilled?: (value: { data: unknown; error: unknown }) => unknown,
      onRejected?: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return chain;
}

describe('Exports API & builders', () => {
  const app = createApp({ corsOrigins: 'http://localhost:5173', nodeEnv: 'test' });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app).get(API_ROUTES.EXPORTS_TRANSACTIONS(WORKSPACE_ID));
    expect(res.status).toBe(HTTP_STATUS.UNAUTHORIZED);
  });

  it('returns 403 when caller role is staff', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: USER_ID, email: 'staff@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === 'workspace_members') {
        return makeQueryChain({ data: { role: 'staff' }, error: null });
      }
      return makeQueryChain({ data: [], error: null });
    });

    const res = await request(app)
      .get(`${API_ROUTES.EXPORTS_TRANSACTIONS(WORKSPACE_ID)}?format=xlsx`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(HTTP_STATUS.FORBIDDEN);
    expect(res.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN);
  });

  it('returns 400 when query validation fails', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: USER_ID, email: 'owner@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === 'workspace_members') {
        return makeQueryChain({ data: { role: 'owner' }, error: null });
      }
      return makeQueryChain({ data: [], error: null });
    });

    const res = await request(app)
      .get(`${API_ROUTES.EXPORTS_TRANSACTIONS(WORKSPACE_ID)}?format=csv`)
      .set('Authorization', 'Bearer valid-token');

    expect(res.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(res.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);
  });

  it('exports valid XLSX stream and matches summary totals on re-read', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: USER_ID, email: 'viewer@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === 'workspace_members') {
        return makeQueryChain({ data: { role: 'viewer' }, error: null });
      }
      if (table === 'workspaces') {
        return makeQueryChain({ data: { name: 'Shree Ganesh Traders' }, error: null });
      }
      if (table === 'transactions') {
        return makeQueryChain({
          data: [
            {
              id: 't1',
              txn_date: '2026-12-15',
              direction: 'in',
              amount_paise: 125_050,
              note: 'Counter sale',
              status: 'active',
              transfer_group_id: null,
              accounts: { name: 'Cash' },
              categories: { name: 'Sales' },
            },
            {
              id: 't2',
              txn_date: '2026-12-15',
              direction: 'out',
              amount_paise: 25_000,
              note: 'Tea',
              status: 'active',
              transfer_group_id: null,
              accounts: { name: 'Cash' },
              categories: { name: 'Food' },
            },
          ],
          error: null,
        });
      }
      return makeQueryChain({ data: [], error: null });
    });

    const res = await request(app)
      .get(
        `${API_ROUTES.EXPORTS_TRANSACTIONS(WORKSPACE_ID)}?format=xlsx&from=2026-12-01&to=2026-12-15`,
      )
      .set('Authorization', 'Bearer valid-token')
      .buffer(true)
      .parse((resStream, cb) => {
        const chunks: Buffer[] = [];
        resStream.on('data', (c: Buffer) => chunks.push(c));
        resStream.on('end', () => cb(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(HTTP_STATUS.OK);
    expect(res.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(res.headers['content-disposition']).toContain(
      'ledgr-transactions-2026-12-01_to_2026-12-15.xlsx',
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(res.body as unknown as Parameters<typeof wb.xlsx.load>[0]);
    const summarySheet = wb.getWorksheet('Summary');
    expect(summarySheet).toBeDefined();
    expect(summarySheet?.getRow(3).getCell(2).value).toBe(1250.5);
    expect(summarySheet?.getRow(4).getCell(2).value).toBe(250);
    expect(summarySheet?.getRow(5).getCell(2).value).toBe(1000.5);
  });

  it('builds valid workbook & PDF buffers directly', async () => {
    const dataset: TransactionsExportDataset = {
      workspaceName: 'Demo Shop',
      from: '2026-12-01',
      to: '2026-12-15',
      includeRunningBalance: true,
      items: [
        {
          id: 't1',
          txnDate: '2026-12-15',
          accountName: 'Cash',
          direction: 'in',
          categoryName: 'Sales',
          note: 'Bill #1',
          status: 'active',
          transferGroupId: null,
          amountPaise: 50_000,
          runningBalancePaise: 150_000,
        },
      ],
      totalInPaise: 50_000,
      totalOutPaise: 0,
      netPaise: 50_000,
    };

    const xlsx = await buildTransactionsWorkbookBuffer(dataset);
    expect(xlsx.byteLength).toBeGreaterThan(1000);

    const pdf = await buildTransactionsPdfBuffer(dataset);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');

    const dayBookDataset: DayBookExportDataset = {
      workspaceName: 'Demo Shop',
      date: '2026-12-15',
      accounts: [
        {
          accountName: 'Cash',
          accountKind: 'cash',
          openingPaise: 100_000,
          inPaise: 50_000,
          outPaise: 10_000,
          expectedClosingPaise: 140_000,
          countedPaise: 140_000,
          differencePaise: 0,
          isClosed: true,
        },
      ],
      entries: dataset.items,
    };
    const dayBookPdf = await buildDayBookPdfBuffer(dayBookDataset);
    expect(dayBookPdf.subarray(0, 5).toString()).toBe('%PDF-');

    const dayBookXlsx = await buildDayBookWorkbookBuffer(dayBookDataset);
    expect(dayBookXlsx.byteLength).toBeGreaterThan(1000);

    const partyDataset: PartyStatementDataset = {
      workspaceName: 'Demo Shop',
      partyName: 'Sharma Hardware',
      partyPhone: '9876543210',
      partyKind: 'customer',
      creditGivenPaise: 50_000,
      paymentReceivedPaise: 20_000,
      outstandingPaise: 30_000,
      entries: [
        {
          entryDate: '2026-12-15',
          kind: 'Credit Given',
          note: 'Cement bags',
          amountPaise: 50_000,
          runningOutstandingPaise: 50_000,
        },
        {
          entryDate: '2026-12-15',
          kind: 'Payment Received',
          note: 'Part payment',
          amountPaise: 20_000,
          runningOutstandingPaise: 30_000,
        },
      ],
    };
    const partyPdf = await buildPartyStatementPdfBuffer(partyDataset);
    expect(partyPdf.subarray(0, 5).toString()).toBe('%PDF-');
  });
});
