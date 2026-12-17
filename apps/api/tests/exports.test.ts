import { API_ERROR_CODES, API_ROUTES, EXPORT_BATCH_SIZE, HTTP_STATUS } from '@ledgr/shared';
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
  fetchDayBookReportDataset,
  fetchTransactionsExportDataset,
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
const ACCOUNT_ID = '33333333-3333-4333-8333-333333333333';
const PARTY_ID = '44444444-4444-4444-8444-444444444444';

function makeQueryChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    in: vi.fn(() => chain),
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

describe('Exports & Reports API + builders (deep unit & integration)', () => {
  const app = createApp({ corsOrigins: 'http://localhost:5173', nodeEnv: 'test' });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated requests on all 3 report routes (401)', async () => {
    const r1 = await request(app).get(API_ROUTES.EXPORTS_TRANSACTIONS(WORKSPACE_ID));
    const r2 = await request(app).get(API_ROUTES.REPORTS_DAY_BOOK(WORKSPACE_ID));
    const r3 = await request(app).get(API_ROUTES.REPORTS_PARTY_STATEMENT(WORKSPACE_ID, PARTY_ID));

    expect(r1.status).toBe(HTTP_STATUS.UNAUTHORIZED);
    expect(r2.status).toBe(HTTP_STATUS.UNAUTHORIZED);
    expect(r3.status).toBe(HTTP_STATUS.UNAUTHORIZED);
  });

  it('blocks staff across transactions export, day-book report, and party statement (403)', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID, email: 'staff@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === 'workspace_members') {
        return makeQueryChain({ data: { role: 'staff' }, error: null });
      }
      return makeQueryChain({ data: [], error: null });
    });

    const r1 = await request(app)
      .get(`${API_ROUTES.EXPORTS_TRANSACTIONS(WORKSPACE_ID)}?format=xlsx`)
      .set('Authorization', 'Bearer valid-token');
    const r2 = await request(app)
      .get(`${API_ROUTES.REPORTS_DAY_BOOK(WORKSPACE_ID)}?date=2026-12-16&format=pdf`)
      .set('Authorization', 'Bearer valid-token');
    const r3 = await request(app)
      .get(API_ROUTES.REPORTS_PARTY_STATEMENT(WORKSPACE_ID, PARTY_ID))
      .set('Authorization', 'Bearer valid-token');

    for (const res of [r1, r2, r3]) {
      expect(res.status).toBe(HTTP_STATUS.FORBIDDEN);
      expect(res.body.error.code).toBe(API_ERROR_CODES.FORBIDDEN);
    }
  });

  it('returns 400 on invalid query parameters or partyId across export endpoints', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID, email: 'owner@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === 'workspace_members') {
        return makeQueryChain({ data: { role: 'owner' }, error: null });
      }
      return makeQueryChain({ data: [], error: null });
    });

    const badFormat = await request(app)
      .get(`${API_ROUTES.EXPORTS_TRANSACTIONS(WORKSPACE_ID)}?format=csv`)
      .set('Authorization', 'Bearer valid-token');
    expect(badFormat.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(badFormat.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);

    const badDate = await request(app)
      .get(`${API_ROUTES.REPORTS_DAY_BOOK(WORKSPACE_ID)}?date=16-12-2026&format=pdf`)
      .set('Authorization', 'Bearer valid-token');
    expect(badDate.status).toBe(HTTP_STATUS.BAD_REQUEST);

    const badPartyId = await request(app)
      .get(API_ROUTES.REPORTS_PARTY_STATEMENT(WORKSPACE_ID, 'not-a-uuid'))
      .set('Authorization', 'Bearer valid-token');
    expect(badPartyId.status).toBe(HTTP_STATUS.BAD_REQUEST);
  });

  it('exports valid XLSX stream and excludes voided & transfer legs from summary totals', async () => {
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
            {
              id: 't3',
              txn_date: '2026-12-15',
              direction: 'out',
              amount_paise: 50_000,
              note: 'Transfer leg',
              status: 'active',
              transfer_group_id: 'grp-1',
              accounts: { name: 'Cash' },
              categories: null,
            },
            {
              id: 't4',
              txn_date: '2026-12-15',
              direction: 'out',
              amount_paise: 99_900,
              note: 'Voided typo',
              status: 'void',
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
        `${API_ROUTES.EXPORTS_TRANSACTIONS(WORKSPACE_ID)}?format=xlsx&from=2026-12-01&to=2026-12-15&includeVoided=true`,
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
    expect(summarySheet?.getRow(6).getCell(2).value).toBe(4);
  });

  it('exports Day Book PDF and Party Statement PDF over HTTP with proper headers and slug', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID, email: 'admin@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === 'workspace_members') {
        return makeQueryChain({ data: { role: 'admin' }, error: null });
      }
      if (table === 'workspaces') {
        return makeQueryChain({ data: { name: 'Ganesh Traders' }, error: null });
      }
      if (table === 'parties') {
        return makeQueryChain({
          data: { name: 'Sharma & Co.', phone: '9876543210', kind: 'customer' },
          error: null,
        });
      }
      if (table === 'party_entries') {
        return makeQueryChain({
          data: [
            {
              entry_date: '2026-12-15',
              kind: 'credit_given',
              amount_paise: 50_000,
              note: 'Cement',
            },
            {
              entry_date: '2026-12-16',
              kind: 'payment_received',
              amount_paise: 20_000,
              note: 'UPI',
            },
          ],
          error: null,
        });
      }
      if (table === 'accounts') {
        return makeQueryChain({
          data: [
            {
              id: ACCOUNT_ID,
              name: 'Cash',
              kind: 'cash',
              opening_balance_paise: 100_000,
              is_active: true,
            },
          ],
          error: null,
        });
      }
      if (table === 'daily_summary') {
        return makeQueryChain({
          data: [
            {
              account_id: ACCOUNT_ID,
              summary_date: '2026-12-15',
              opening_paise: 100_000,
              in_paise: 20_000,
              out_paise: 5_000,
              expected_closing_paise: 115_000,
            },
          ],
          error: null,
        });
      }
      return makeQueryChain({ data: [], error: null });
    });

    const dayBookRes = await request(app)
      .get(`${API_ROUTES.REPORTS_DAY_BOOK(WORKSPACE_ID)}?date=2026-12-16&format=pdf`)
      .set('Authorization', 'Bearer valid-token')
      .buffer(true)
      .parse((resStream, cb) => {
        const chunks: Buffer[] = [];
        resStream.on('data', (c: Buffer) => chunks.push(c));
        resStream.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(dayBookRes.status).toBe(HTTP_STATUS.OK);
    expect(dayBookRes.headers['content-type']).toContain('application/pdf');
    expect((dayBookRes.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    const partyRes = await request(app)
      .get(API_ROUTES.REPORTS_PARTY_STATEMENT(WORKSPACE_ID, PARTY_ID))
      .set('Authorization', 'Bearer valid-token')
      .buffer(true)
      .parse((resStream, cb) => {
        const chunks: Buffer[] = [];
        resStream.on('data', (c: Buffer) => chunks.push(c));
        resStream.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(partyRes.status).toBe(HTTP_STATUS.OK);
    expect(partyRes.headers['content-disposition']).toContain('ledgr-party-sharma-co-.pdf');
    expect((partyRes.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('paginates across multiple batches and computes prior running balances accurately', async () => {
    const batch1 = Array.from({ length: EXPORT_BATCH_SIZE }, (_, idx) => ({
      id: `t-${idx}`,
      txn_date: '2026-12-10',
      direction: 'in',
      amount_paise: 100,
      note: `Sale #${idx}`,
      status: 'active',
      transfer_group_id: null,
      accounts: { name: 'Cash' },
      categories: { name: 'Sales' },
    }));
    const batch2 = [
      {
        id: 't-last',
        txn_date: '2026-12-11',
        direction: 'out',
        amount_paise: 500,
        note: 'Expense',
        status: 'active',
        transfer_group_id: null,
        accounts: { name: 'Cash' },
        categories: { name: 'Food' },
      },
    ];

    let txnCall = 0;
    const mockSupabase = {
      from: (table: string) => {
        if (table === 'workspaces') {
          return makeQueryChain({ data: { name: 'Big Store' }, error: null });
        }
        if (table === 'accounts') {
          return makeQueryChain({ data: { opening_balance_paise: 10_000 }, error: null });
        }
        if (table === 'transactions') {
          txnCall += 1;
          if (txnCall === 1) return makeQueryChain({ data: batch1, error: null });
          if (txnCall === 2) return makeQueryChain({ data: batch2, error: null });
          // Third call is priorTxns before 'from'
          return makeQueryChain({
            data: [
              { direction: 'in', amount_paise: 2000 },
              { direction: 'out', amount_paise: 500 },
            ],
            error: null,
          });
        }
        return makeQueryChain({ data: [], error: null });
      },
    };

    const dataset = await fetchTransactionsExportDataset(mockSupabase as never, WORKSPACE_ID, {
      format: 'xlsx',
      accountId: ACCOUNT_ID,
      from: '2026-12-10',
      includeVoided: false,
    });

    expect(dataset.includeRunningBalance).toBe(true);
    expect(dataset.items).toHaveLength(EXPORT_BATCH_SIZE + 1);
    // Prior net = 10,000 + 2,000 - 500 = 11,500. First row +100 => 11,600.
    expect(dataset.items[0]?.runningBalancePaise).toBe(11_600);
    // Final row after 500 * 100 in and 500 out => 11,500 + 50,000 - 500 = 61,000.
    expect(dataset.items[EXPORT_BATCH_SIZE]?.runningBalancePaise).toBe(61_000);
    expect(dataset.totalInPaise).toBe(50_000);
    expect(dataset.totalOutPaise).toBe(500);
    expect(dataset.netPaise).toBe(49_500);
  });

  it('carries forward negative expected closing in Day Book datasets when target date has no rows', async () => {
    const mockSupabase = {
      from: (table: string) => {
        if (table === 'workspaces') return makeQueryChain({ data: { name: 'Shop' }, error: null });
        if (table === 'accounts') {
          return makeQueryChain({
            data: [
              {
                id: ACCOUNT_ID,
                name: 'UPI',
                kind: 'upi',
                opening_balance_paise: 0,
                is_active: true,
              },
            ],
            error: null,
          });
        }
        if (table === 'daily_summary') {
          return makeQueryChain({
            data: [
              {
                account_id: ACCOUNT_ID,
                summary_date: '2026-12-15',
                opening_paise: 0,
                in_paise: 0,
                out_paise: 25_000,
                expected_closing_paise: -25_000,
              },
            ],
            error: null,
          });
        }
        return makeQueryChain({ data: [], error: null });
      },
    };

    const dayBook = await fetchDayBookReportDataset(mockSupabase as never, WORKSPACE_ID, {
      date: '2026-12-16',
      format: 'pdf',
    });

    expect(dayBook.accounts).toHaveLength(1);
    expect(dayBook.accounts[0]?.openingPaise).toBe(-25_000);
    expect(dayBook.accounts[0]?.expectedClosingPaise).toBe(-25_000);
    expect(dayBook.accounts[0]?.isClosed).toBe(false);
  });

  it('builds valid workbook & PDF buffers across empty, negative-balance, voided, and settled edge cases', async () => {
    const richDataset: TransactionsExportDataset = {
      workspaceName: 'Demo Shop',
      from: '2026-12-01',
      to: '2026-12-16',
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
        {
          id: 't2',
          txnDate: '2026-12-16',
          accountName: 'Cash',
          direction: 'out',
          categoryName: 'Voided',
          note: '',
          status: 'void',
          transferGroupId: null,
          amountPaise: 10_000,
          runningBalancePaise: 150_000,
        },
      ],
      totalInPaise: 50_000,
      totalOutPaise: 0,
      netPaise: 50_000,
    };

    const emptyDataset: TransactionsExportDataset = {
      workspaceName: 'Empty Shop',
      from: 'All',
      to: 'All',
      includeRunningBalance: false,
      items: [],
      totalInPaise: 0,
      totalOutPaise: 0,
      netPaise: 0,
    };

    expect((await buildTransactionsWorkbookBuffer(richDataset)).byteLength).toBeGreaterThan(1000);
    expect((await buildTransactionsWorkbookBuffer(emptyDataset)).byteLength).toBeGreaterThan(1000);
    expect((await buildTransactionsPdfBuffer(richDataset)).subarray(0, 5).toString()).toBe('%PDF-');
    expect((await buildTransactionsPdfBuffer(emptyDataset)).subarray(0, 5).toString()).toBe(
      '%PDF-',
    );

    const dayBookDataset: DayBookExportDataset = {
      workspaceName: 'Demo Shop',
      date: '2026-12-16',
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
        {
          accountName: 'UPI',
          accountKind: 'upi',
          openingPaise: -25_000,
          inPaise: 0,
          outPaise: 0,
          expectedClosingPaise: -25_000,
          countedPaise: 0,
          differencePaise: 25_000,
          isClosed: false,
        },
      ],
      entries: [],
    };
    expect((await buildDayBookPdfBuffer(dayBookDataset)).subarray(0, 5).toString()).toBe('%PDF-');
    expect((await buildDayBookWorkbookBuffer(dayBookDataset)).byteLength).toBeGreaterThan(1000);

    const settledParty: PartyStatementDataset = {
      workspaceName: 'Demo Shop',
      partyName: 'Zero Balance Customer',
      partyPhone: '',
      partyKind: 'supplier',
      creditGivenPaise: 0,
      paymentReceivedPaise: 0,
      outstandingPaise: 0,
      entries: [],
    };
    expect((await buildPartyStatementPdfBuffer(settledParty)).subarray(0, 5).toString()).toBe(
      '%PDF-',
    );
  });

  it('filters transactions export query with multiple categoryIds via .in() and validates UUIDs', async () => {
    const catChain = makeQueryChain({ data: [], error: null });
    mockFrom.mockImplementation((table: string) => {
      if (table === 'workspaces') {
        return makeQueryChain({ data: { name: 'Multi Cat Shop' }, error: null });
      }
      if (table === 'transactions') {
        return catChain;
      }
      return makeQueryChain({ data: [], error: null });
    });

    await fetchTransactionsExportDataset({ from: mockFrom } as never, WORKSPACE_ID, {
      format: 'xlsx',
      includeVoided: false,
      categoryIds: [ACCOUNT_ID, PARTY_ID],
    });

    expect(catChain.in).toHaveBeenCalledWith('category_id', [ACCOUNT_ID, PARTY_ID]);
  });
});
