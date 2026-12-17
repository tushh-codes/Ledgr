import { describe, expect, it } from 'vitest';
import {
  ACCOUNT_KINDS,
  ALL_TIME_START_DATE,
  API_ROUTES,
  API_ROUTE_PATTERNS,
  BulkVoidTransactionsSchema,
  CAPABILITIES,
  CATEGORY_KINDS,
  CloseDaySchema,
  CreateAccountSchema,
  CreateCategorySchema,
  CreatePartySchema,
  CreateTransactionSchema,
  CreateTransferSchema,
  CreateWorkspaceSchema,
  DATE_RANGE_PRESETS,
  DayBookReportQuerySchema,
  EXPORT_FORMATS,
  ExportTransactionsQuerySchema,
  ForgotPasswordSchema,
  hasCapability,
  ImportCommitRequestSchema,
  ImportCommitRowSchema,
  LoginSchema,
  MAX_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_PAISE_AMOUNT,
  MAX_PASSWORD_LENGTH,
  MAX_PHONE_LENGTH,
  MAX_STAFF_BACKDATE_DAYS,
  MAX_VOID_REASON_LENGTH,
  MIN_PASSWORD_LENGTH,
  NonNegativePaiseAmountSchema,
  PaiseAmountSchema,
  PARTY_KINDS,
  RecordCreditGivenSchema,
  RecordPartySettlementSchema,
  ReopenDaySchema,
  ResetPasswordSchema,
  ResetWorkspaceDataSchema,
  ROLE_CAPABILITIES,
  SignupSchema,
  TxnDirectionSchema,
  UpdateAccountSchema,
  UpdateCategorySchema,
  UpdatePartySchema,
  UpdateTransactionSchema,
  UpdateWorkspaceSettingsSchema,
  VoidTransactionSchema,
  VoidTransactionsByDateSchema,
  WEB_ROUTES,
  WORKSPACE_ROLES,
  type Capability,
  type WorkspaceRole,
} from './index.js';

const UUID_1 = '11111111-1111-4111-8111-111111111111';
const UUID_2 = '22222222-2222-4222-8222-222222222222';
const UUID_3 = '33333333-3333-4333-8333-333333333333';

describe('@ledgr/shared money & primitive invariants', () => {
  it('validates positive integer paise boundaries strictly', () => {
    expect(PaiseAmountSchema.safeParse(1).success).toBe(true);
    expect(PaiseAmountSchema.safeParse(10_500).success).toBe(true);
    expect(PaiseAmountSchema.safeParse(MAX_PAISE_AMOUNT).success).toBe(true);

    expect(PaiseAmountSchema.safeParse(0).success).toBe(false);
    expect(PaiseAmountSchema.safeParse(-1).success).toBe(false);
    expect(PaiseAmountSchema.safeParse(-25_000).success).toBe(false);
    expect(PaiseAmountSchema.safeParse(10.5).success).toBe(false);
    expect(PaiseAmountSchema.safeParse(0.01).success).toBe(false);
    expect(PaiseAmountSchema.safeParse(Number.NaN).success).toBe(false);
    expect(PaiseAmountSchema.safeParse(Number.POSITIVE_INFINITY).success).toBe(false);
    expect(PaiseAmountSchema.safeParse(MAX_PAISE_AMOUNT + 1).success).toBe(false);
    expect(PaiseAmountSchema.safeParse('100').success).toBe(false);
  });

  it('validates non-negative paise boundaries for opening & counted balances', () => {
    expect(NonNegativePaiseAmountSchema.safeParse(0).success).toBe(true);
    expect(NonNegativePaiseAmountSchema.safeParse(1).success).toBe(true);
    expect(NonNegativePaiseAmountSchema.safeParse(MAX_PAISE_AMOUNT).success).toBe(true);

    expect(NonNegativePaiseAmountSchema.safeParse(-1).success).toBe(false);
    expect(NonNegativePaiseAmountSchema.safeParse(-25_000).success).toBe(false);
    expect(NonNegativePaiseAmountSchema.safeParse(12.34).success).toBe(false);
    expect(NonNegativePaiseAmountSchema.safeParse(MAX_PAISE_AMOUNT + 1).success).toBe(false);
  });

  it('enforces direction enum strictly', () => {
    expect(TxnDirectionSchema.safeParse('in').success).toBe(true);
    expect(TxnDirectionSchema.safeParse('out').success).toBe(true);
    expect(TxnDirectionSchema.safeParse('credit').success).toBe(false);
    expect(TxnDirectionSchema.safeParse('debit').success).toBe(false);
    expect(TxnDirectionSchema.safeParse('').success).toBe(false);
  });
});

describe('@ledgr/shared complete RBAC capability matrix (52 role x capability pairs)', () => {
  const expectedMatrix: Record<WorkspaceRole, readonly Capability[]> = {
    owner: CAPABILITIES,
    admin: [
      'view_ledger',
      'add_transaction',
      'edit_transaction',
      'void_transaction',
      'close_day',
      'reopen_day',
      'manage_accounts',
      'manage_categories',
      'manage_parties',
      'export_reports',
      'view_audit_log',
    ],
    staff: ['view_ledger', 'add_transaction'],
    viewer: ['view_ledger', 'export_reports'],
  };

  for (const role of WORKSPACE_ROLES) {
    for (const capability of CAPABILITIES) {
      const expected = expectedMatrix[role].includes(capability);
      it(`grants ${role} -> ${capability}: ${String(expected)}`, () => {
        expect(hasCapability(role, capability)).toBe(expected);
      });
    }
  }

  it('keeps strict privilege hierarchy owner > admin > staff = viewer count', () => {
    expect(ROLE_CAPABILITIES.owner.length).toBe(CAPABILITIES.length);
    expect(ROLE_CAPABILITIES.admin.length).toBeGreaterThan(ROLE_CAPABILITIES.staff.length);
    expect(ROLE_CAPABILITIES.admin.length).toBeGreaterThan(ROLE_CAPABILITIES.viewer.length);
  });
});

describe('@ledgr/shared route maps', () => {
  it('builds consistent API and web routes without removed invite routes', () => {
    expect(API_ROUTE_PATTERNS.HEALTH).toBe('/health');
    expect(API_ROUTE_PATTERNS.ME).toBe('/api/me');
    expect(API_ROUTES.EXPORTS_TRANSACTIONS('ws-123')).toBe(
      '/api/workspaces/ws-123/exports/transactions',
    );
    expect(API_ROUTES.REPORTS_DAY_BOOK('ws-123')).toBe('/api/workspaces/ws-123/reports/day-book');
    expect(API_ROUTES.REPORTS_PARTY_STATEMENT('ws-123', 'p-456')).toBe(
      '/api/workspaces/ws-123/reports/party-statement/p-456',
    );
    expect(API_ROUTES.IMPORTS_PREVIEW('ws-123')).toBe('/api/workspaces/ws-123/imports/preview');
    expect(API_ROUTES.IMPORTS_COMMIT('ws-123')).toBe('/api/workspaces/ws-123/imports/commit');
    expect(WEB_ROUTES.TRANSACTIONS).toBe('/app/transactions');
    expect(WEB_ROUTES.DAILY_BOOK).toBe('/app/daily-book');
    expect(WEB_ROUTES.PARTIES).toBe('/app/parties');
    expect(WEB_ROUTES.IMPORT).toBe('/app/import');
    expect(WEB_ROUTES.AUDIT).toBe('/app/audit');
    expect('MEMBERS' in WEB_ROUTES).toBe(false);
    expect('ACCEPT_INVITE' in WEB_ROUTES).toBe(false);
  });
});

describe('@ledgr/shared auth and workspace schemas', () => {
  it('enforces auth validation boundaries', () => {
    expect(
      SignupSchema.safeParse({
        fullName: 'Tushar',
        email: 'tushar@example.com',
        password: 'a'.repeat(MIN_PASSWORD_LENGTH - 1),
      }).success,
    ).toBe(false);

    expect(
      SignupSchema.safeParse({
        fullName: 'Tushar',
        email: 'tushar@example.com',
        password: 'a'.repeat(MIN_PASSWORD_LENGTH),
      }).success,
    ).toBe(true);

    expect(
      SignupSchema.safeParse({
        fullName: 'Tushar',
        email: 'tushar@example.com',
        password: 'a'.repeat(MAX_PASSWORD_LENGTH + 1),
      }).success,
    ).toBe(false);

    expect(
      SignupSchema.safeParse({ fullName: '  ', email: 't@e.com', password: 'valid-password' })
        .success,
    ).toBe(false);
    expect(LoginSchema.safeParse({ email: 'bad-email', password: 'x' }).success).toBe(false);
    expect(LoginSchema.safeParse({ email: 'tushar@example.com', password: '' }).success).toBe(
      false,
    );
    expect(ForgotPasswordSchema.safeParse({ email: 'valid@example.com' }).success).toBe(true);

    expect(
      ResetPasswordSchema.safeParse({
        password: 'valid-long-password',
        confirmPassword: 'valid-long-password',
      }).success,
    ).toBe(true);

    expect(
      ResetPasswordSchema.safeParse({
        password: 'valid-long-password',
        confirmPassword: 'mismatch-password',
      }).success,
    ).toBe(false);
  });

  it('validates workspace onboarding and policy settings boundaries', () => {
    expect(
      CreateWorkspaceSchema.safeParse({
        name: 'Shree Ganesh Traders',
        openingCashPaise: 50_000,
        accounts: [{ name: 'Cash', kind: 'cash', openingBalancePaise: 50_000, enabled: true }],
      }).success,
    ).toBe(true);

    expect(
      CreateWorkspaceSchema.safeParse({
        name: 'Shop',
        openingCashPaise: 0,
        accounts: [{ name: 'Cash', kind: 'cash', openingBalancePaise: 0, enabled: false }],
      }).success,
    ).toBe(false);

    expect(
      UpdateWorkspaceSettingsSchema.safeParse({
        name: 'Shop',
        staffBackdateDays: 0,
      }).success,
    ).toBe(true);

    expect(
      UpdateWorkspaceSettingsSchema.safeParse({
        name: 'Shop',
        staffBackdateDays: '7',
      }).success,
    ).toBe(true);

    expect(
      UpdateWorkspaceSettingsSchema.safeParse({
        name: 'Shop',
        staffBackdateDays: MAX_STAFF_BACKDATE_DAYS,
      }).success,
    ).toBe(true);

    expect(
      UpdateWorkspaceSettingsSchema.safeParse({
        name: 'Shop',
        staffBackdateDays: -1,
      }).success,
    ).toBe(false);

    expect(
      UpdateWorkspaceSettingsSchema.safeParse({
        name: 'Shop',
        staffBackdateDays: MAX_STAFF_BACKDATE_DAYS + 1,
      }).success,
    ).toBe(false);

    expect(
      UpdateWorkspaceSettingsSchema.safeParse({
        name: 'Shop',
        staffBackdateDays: 1.5,
      }).success,
    ).toBe(false);
  });
});

describe('@ledgr/shared ledger, party, and import schemas', () => {
  it('validates account and category schemas across kinds and boundaries', () => {
    for (const kind of ACCOUNT_KINDS) {
      expect(
        CreateAccountSchema.safeParse({ name: `Acc ${kind}`, kind, openingBalancePaise: 0 })
          .success,
      ).toBe(true);
    }
    expect(CreateAccountSchema.safeParse({ name: '', kind: 'cash' }).success).toBe(false);
    expect(
      CreateAccountSchema.safeParse({ name: 'x'.repeat(MAX_NAME_LENGTH + 1), kind: 'cash' })
        .success,
    ).toBe(false);
    expect(
      UpdateAccountSchema.safeParse({ name: 'Cash Drawer', kind: 'cash', openingBalancePaise: -1 })
        .success,
    ).toBe(false);

    for (const kind of CATEGORY_KINDS) {
      expect(CreateCategorySchema.safeParse({ name: `Cat ${kind}`, kind }).success).toBe(true);
    }
    expect(UpdateCategorySchema.safeParse({ name: '  Tea & Snacks  ' }).success).toBe(true);
  });

  it('validates transaction, transfer, void, day-close, and reopen schemas', () => {
    const validTxn = {
      accountId: UUID_1,
      direction: 'in' as const,
      amountPaise: 15_000,
      categoryId: UUID_2,
      partyId: UUID_3,
      txnDate: '2026-12-16',
      note: 'Cash sale',
    };
    expect(CreateTransactionSchema.safeParse(validTxn).success).toBe(true);
    expect(
      UpdateTransactionSchema.safeParse({ ...validTxn, categoryId: null, partyId: null }).success,
    ).toBe(true);

    expect(CreateTransactionSchema.safeParse({ ...validTxn, accountId: 'bad-id' }).success).toBe(
      false,
    );
    expect(CreateTransactionSchema.safeParse({ ...validTxn, txnDate: '16-12-2026' }).success).toBe(
      false,
    );
    expect(CreateTransactionSchema.safeParse({ ...validTxn, amountPaise: 0 }).success).toBe(false);
    expect(
      CreateTransactionSchema.safeParse({ ...validTxn, note: 'n'.repeat(MAX_NOTE_LENGTH + 1) })
        .success,
    ).toBe(false);

    const sameAccountTransfer = CreateTransferSchema.safeParse({
      fromAccountId: UUID_1,
      toAccountId: UUID_1,
      amountPaise: 5000,
      txnDate: '2026-12-16',
      note: '',
    });
    expect(sameAccountTransfer.success).toBe(false);
    if (!sameAccountTransfer.success) {
      expect(sameAccountTransfer.error.issues[0]?.path).toEqual(['toAccountId']);
    }

    expect(
      CreateTransferSchema.safeParse({
        fromAccountId: UUID_1,
        toAccountId: UUID_2,
        amountPaise: 5000,
        txnDate: '2026-12-16',
        note: 'Bank deposit',
      }).success,
    ).toBe(true);

    expect(VoidTransactionSchema.safeParse({ reason: '   ' }).success).toBe(false);
    expect(
      VoidTransactionSchema.safeParse({ reason: 'r'.repeat(MAX_VOID_REASON_LENGTH + 1) }).success,
    ).toBe(false);
    expect(VoidTransactionSchema.safeParse({ reason: 'Duplicate entry' }).success).toBe(true);

    expect(
      CloseDaySchema.safeParse({
        accountId: UUID_1,
        closingDate: '2026-12-16',
        countedPaise: 0,
        note: '',
      }).success,
    ).toBe(true);

    expect(
      CloseDaySchema.safeParse({
        accountId: UUID_1,
        closingDate: '2026-12-16',
        countedPaise: -25_000,
        note: '',
      }).success,
    ).toBe(false);

    expect(ReopenDaySchema.safeParse({ reason: '' }).success).toBe(false);
    expect(ReopenDaySchema.safeParse({ reason: 'Missed late entry' }).success).toBe(true);
  });

  it('validates export, day-book report, party, and import schemas', () => {
    for (const fmt of EXPORT_FORMATS) {
      expect(
        ExportTransactionsQuerySchema.safeParse({
          format: fmt,
          from: '2026-12-01',
          to: '2026-12-16',
        }).success,
      ).toBe(true);
      expect(DayBookReportQuerySchema.safeParse({ format: fmt, date: '2026-12-16' }).success).toBe(
        true,
      );
    }

    const exp = ExportTransactionsQuerySchema.safeParse({ includeVoided: 'true' });
    expect(exp.success).toBe(true);
    if (exp.success) {
      expect(exp.data.format).toBe('xlsx');
      expect(exp.data.includeVoided).toBe(true);
    }
    const multiCatExp = ExportTransactionsQuerySchema.safeParse({
      categoryIds: `${UUID_1}, ${UUID_2},${UUID_1}`,
    });
    expect(multiCatExp.success).toBe(true);
    if (multiCatExp.success) {
      expect(multiCatExp.data.categoryIds).toEqual([UUID_1, UUID_2]);
    }
    expect(ExportTransactionsQuerySchema.safeParse({ categoryIds: ['not-a-uuid'] }).success).toBe(
      false,
    );
    expect(ExportTransactionsQuerySchema.safeParse({ format: 'csv' }).success).toBe(false);
    expect(DayBookReportQuerySchema.safeParse({ date: 'invalid' }).success).toBe(false);

    for (const kind of PARTY_KINDS) {
      expect(CreatePartySchema.safeParse({ name: 'Sharma Hardware', kind }).success).toBe(true);
    }
    expect(
      UpdatePartySchema.safeParse({ name: 'A', phone: '9'.repeat(MAX_PHONE_LENGTH + 1) }).success,
    ).toBe(false);
    expect(
      RecordCreditGivenSchema.safeParse({
        partyId: UUID_1,
        entryDate: '2026-12-16',
        amountPaise: 25_000,
        accountId: null,
        note: 'Goods',
      }).success,
    ).toBe(true);
    expect(
      RecordPartySettlementSchema.safeParse({
        partyId: UUID_1,
        accountId: UUID_2,
        entryDate: '2026-12-16',
        amountPaise: 10_000,
        note: 'UPI received',
      }).success,
    ).toBe(true);

    expect(
      ImportCommitRowSchema.safeParse({
        txnDate: '2026-12-16',
        accountId: UUID_1,
        direction: 'in',
        amountPaise: 1000,
        note: 'Sales',
      }).success,
    ).toBe(true);
    expect(ImportCommitRequestSchema.safeParse({ filename: 'sheet.xlsx', rows: [] }).success).toBe(
      false,
    );
    expect(
      ImportCommitRequestSchema.safeParse({
        filename: '   ',
        rows: [
          { txnDate: '2026-12-16', accountId: UUID_1, direction: 'in', amountPaise: 100, note: '' },
        ],
      }).success,
    ).toBe(false);
  });

  it('validates bulk void, date void, workspace reset schemas, and expanded date presets', () => {
    expect(DATE_RANGE_PRESETS).toContain('last_30_days');
    expect(DATE_RANGE_PRESETS).toContain('all_time');
    expect(DATE_RANGE_PRESETS).toContain('single_day');
    expect(ALL_TIME_START_DATE).toBe('2000-01-01');

    expect(
      BulkVoidTransactionsSchema.safeParse({
        transactionIds: [UUID_1, UUID_2],
        reason: 'Duplicate entries',
      }).success,
    ).toBe(true);
    expect(
      BulkVoidTransactionsSchema.safeParse({ transactionIds: [], reason: 'Test' }).success,
    ).toBe(false);

    expect(
      VoidTransactionsByDateSchema.safeParse({
        txnDate: '2026-12-16',
        accountId: null,
        reason: 'Cleared test entries',
      }).success,
    ).toBe(true);
    expect(
      VoidTransactionsByDateSchema.safeParse({ txnDate: '16-12-2026', reason: 'Bad date' }).success,
    ).toBe(false);

    const resetValid = ResetWorkspaceDataSchema.safeParse({ confirmationName: 'Daily Ledger' });
    expect(resetValid.success).toBe(true);
    if (resetValid.success) {
      expect(resetValid.data.resetOpeningBalances).toBe(true);
    }
    expect(ResetWorkspaceDataSchema.safeParse({ confirmationName: '   ' }).success).toBe(false);
  });
});
