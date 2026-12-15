import { describe, expect, it } from 'vitest';
import {
  API_ROUTES,
  API_ROUTE_PATTERNS,
  CloseDaySchema,
  CreateTransactionSchema,
  CreateTransferSchema,
  CreateWorkspaceSchema,
  ExportTransactionsQuerySchema,
  ForgotPasswordSchema,
  hasCapability,
  LoginSchema,
  MAX_PAISE_AMOUNT,
  MAX_STAFF_BACKDATE_DAYS,
  NonNegativePaiseAmountSchema,
  PaiseAmountSchema,
  ResetPasswordSchema,
  ROLE_CAPABILITIES,
  SignupSchema,
  TxnDirectionSchema,
  UpdateWorkspaceSettingsSchema,
  VoidTransactionSchema,
  WEB_ROUTES,
} from './index.js';

describe('@ledgr/shared contracts', () => {
  it('validates positive integer paise amounts strictly', () => {
    expect(PaiseAmountSchema.safeParse(10_500).success).toBe(true);
    expect(PaiseAmountSchema.safeParse(0).success).toBe(false);
    expect(PaiseAmountSchema.safeParse(-100).success).toBe(false);
    expect(PaiseAmountSchema.safeParse(10.5).success).toBe(false);
    expect(PaiseAmountSchema.safeParse(MAX_PAISE_AMOUNT + 1).success).toBe(false);
  });

  it('allows zero for non-negative paise amounts', () => {
    expect(NonNegativePaiseAmountSchema.safeParse(0).success).toBe(true);
    expect(NonNegativePaiseAmountSchema.safeParse(-1).success).toBe(false);
  });

  it('enforces in/out direction enum', () => {
    expect(TxnDirectionSchema.safeParse('in').success).toBe(true);
    expect(TxnDirectionSchema.safeParse('out').success).toBe(true);
    expect(TxnDirectionSchema.safeParse('credit').success).toBe(false);
  });

  it('enforces RBAC capability matrix per role', () => {
    expect(hasCapability('owner', 'manage_members')).toBe(true);
    expect(hasCapability('admin', 'manage_members')).toBe(false);
    expect(hasCapability('admin', 'reopen_day')).toBe(true);
    expect(hasCapability('staff', 'add_transaction')).toBe(true);
    expect(hasCapability('staff', 'edit_transaction')).toBe(false);
    expect(hasCapability('viewer', 'export_reports')).toBe(true);
    expect(hasCapability('viewer', 'add_transaction')).toBe(false);
    expect(ROLE_CAPABILITIES.owner.length).toBeGreaterThan(ROLE_CAPABILITIES.admin.length);
  });

  it('builds consistent API and web routes', () => {
    expect(API_ROUTE_PATTERNS.ME).toBe('/api/me');
    expect(API_ROUTES.EXPORTS_TRANSACTIONS('ws-123')).toBe(
      '/api/workspaces/ws-123/exports/transactions',
    );
    expect(WEB_ROUTES.TRANSACTIONS).toBe('/app/transactions');
  });

  it('validates auth schemas cleanly', () => {
    expect(
      SignupSchema.safeParse({
        fullName: 'Tushar',
        email: 'tushar@example.com',
        password: 'short',
      }).success,
    ).toBe(false);

    expect(
      SignupSchema.safeParse({
        fullName: 'Tushar',
        email: 'tushar@example.com',
        password: 'valid-long-password',
      }).success,
    ).toBe(true);

    expect(LoginSchema.safeParse({ email: 'tushar@example.com', password: 'x' }).success).toBe(
      true,
    );

    expect(ForgotPasswordSchema.safeParse({ email: 'bad' }).success).toBe(false);

    expect(
      ResetPasswordSchema.safeParse({
        password: 'valid-long-password',
        confirmPassword: 'mismatch-password',
      }).success,
    ).toBe(false);
  });

  it('validates workspace creation and settings schemas', () => {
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
        staffBackdateDays: MAX_STAFF_BACKDATE_DAYS,
      }).success,
    ).toBe(true);

    expect(
      UpdateWorkspaceSettingsSchema.safeParse({
        name: 'Shop',
        staffBackdateDays: MAX_STAFF_BACKDATE_DAYS + 1,
      }).success,
    ).toBe(false);
  });

  it('validates transaction, transfer, void, day-close, and export schemas', () => {
    const id1 = '11111111-1111-4111-8111-111111111111';
    const id2 = '22222222-2222-4222-8222-222222222222';

    expect(
      CreateTransactionSchema.safeParse({
        accountId: id1,
        direction: 'in',
        amountPaise: 15_000,
        txnDate: '2026-12-15',
        note: 'Cash sale',
      }).success,
    ).toBe(true);

    expect(
      CreateTransferSchema.safeParse({
        fromAccountId: id1,
        toAccountId: id1,
        amountPaise: 5000,
        txnDate: '2026-12-15',
        note: '',
      }).success,
    ).toBe(false);

    expect(
      CreateTransferSchema.safeParse({
        fromAccountId: id1,
        toAccountId: id2,
        amountPaise: 5000,
        txnDate: '2026-12-15',
        note: 'Bank deposit',
      }).success,
    ).toBe(true);

    expect(VoidTransactionSchema.safeParse({ reason: '   ' }).success).toBe(false);
    expect(
      CloseDaySchema.safeParse({
        accountId: id1,
        closingDate: '2026-12-15',
        countedPaise: 0,
        note: '',
      }).success,
    ).toBe(true);

    const exp = ExportTransactionsQuerySchema.safeParse({
      format: 'xlsx',
      includeVoided: 'true',
    });
    expect(exp.success).toBe(true);
    if (exp.success) {
      expect(exp.data.includeVoided).toBe(true);
    }
  });
});
