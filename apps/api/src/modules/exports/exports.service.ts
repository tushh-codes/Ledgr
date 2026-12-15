import { createRequire } from 'node:module';
import path from 'node:path';
import {
  BUSINESS_TIMEZONE,
  DEFAULT_LOCALE,
  EXPORT_BATCH_SIZE,
  EXPORT_MAX_ROWS,
  MAX_DECIMAL_PLACES,
  PAISE_PER_RUPEE,
  type Database,
  type DayBookReportQuery,
  type ExportTransactionsQuery,
} from '@ledgr/shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import ExcelJS from 'exceljs';
import type * as PdfMakeTypes from 'pdfmake';
import type { Content } from 'pdfmake';

type PdfDocDefinition = Parameters<(typeof PdfMakeTypes)['createPdf']>[0];

const require = createRequire(import.meta.url);
const pdfmake = require('pdfmake') as {
  setFonts: (fonts: Record<string, Record<string, string>>) => void;
  setUrlAccessPolicy: (cb: (url: string) => boolean) => void;
  setLocalAccessPolicy: (cb: (filePath: string) => boolean) => void;
  createPdf: (docDefinition: PdfDocDefinition) => { getBuffer: () => Promise<Buffer> };
};

const ROBOTO_FONTS_DIR = path.join(
  path.dirname(require.resolve('pdfmake/package.json')),
  'fonts/Roboto',
);

let pdfConfigured = false;
function ensurePdfConfigured(): void {
  if (pdfConfigured) {
    return;
  }
  pdfmake.setUrlAccessPolicy(() => false);
  pdfmake.setLocalAccessPolicy((filePath) => path.resolve(filePath).startsWith(ROBOTO_FONTS_DIR));
  pdfmake.setFonts({
    Roboto: {
      normal: path.join(ROBOTO_FONTS_DIR, 'Roboto-Regular.ttf'),
      bold: path.join(ROBOTO_FONTS_DIR, 'Roboto-Medium.ttf'),
      italics: path.join(ROBOTO_FONTS_DIR, 'Roboto-Italic.ttf'),
      bolditalics: path.join(ROBOTO_FONTS_DIR, 'Roboto-MediumItalic.ttf'),
    },
  });
  pdfConfigured = true;
}

const EXCEL_INR_NUMFMT = '#,##,##0.00';
const indianIntFormatter = new Intl.NumberFormat(DEFAULT_LOCALE, { maximumFractionDigits: 0 });

export function formatPaiseInr(paise: number): string {
  const isNeg = paise < 0;
  const absBig = BigInt(isNeg ? -paise : paise);
  const divisor = BigInt(PAISE_PER_RUPEE);
  const whole = indianIntFormatter.format(absBig / divisor);
  const rem = Number(absBig % divisor);
  const sign = isNeg ? '-' : '';
  return `${sign}₹${whole}.${String(rem).padStart(MAX_DECIMAL_PLACES, '0')}`;
}

export function paiseToRupeesNumber(paise: number): number {
  const isNeg = paise < 0;
  const absBig = BigInt(isNeg ? -paise : paise);
  const divisor = BigInt(PAISE_PER_RUPEE);
  const whole = Number(absBig / divisor);
  const rem = Number(absBig % divisor) / PAISE_PER_RUPEE;
  const value = whole + rem;
  return isNeg ? -value : value;
}

export interface ExportTransactionItem {
  id: string;
  txnDate: string;
  accountName: string;
  direction: 'in' | 'out';
  categoryName: string;
  note: string;
  status: 'active' | 'void';
  transferGroupId: string | null;
  amountPaise: number;
  runningBalancePaise?: number;
}

export interface TransactionsExportDataset {
  workspaceName: string;
  from: string;
  to: string;
  includeRunningBalance: boolean;
  items: ExportTransactionItem[];
  totalInPaise: number;
  totalOutPaise: number;
  netPaise: number;
}

export interface DayBookExportAccountRow {
  accountName: string;
  accountKind: string;
  openingPaise: number;
  inPaise: number;
  outPaise: number;
  expectedClosingPaise: number;
  countedPaise: number | null;
  differencePaise: number | null;
  isClosed: boolean;
}

export interface DayBookExportDataset {
  workspaceName: string;
  date: string;
  accounts: DayBookExportAccountRow[];
  entries: ExportTransactionItem[];
}

interface RawTxnSelectRow {
  id: string;
  txn_date: string;
  direction: 'in' | 'out';
  amount_paise: number;
  note: string;
  status: 'active' | 'void';
  transfer_group_id: string | null;
  accounts: { name: string } | { name: string }[] | null;
  categories: { name: string } | { name: string }[] | null;
}

function mapExportRow(row: RawTxnSelectRow): ExportTransactionItem {
  const accRel = Array.isArray(row.accounts) ? row.accounts[0] : row.accounts;
  const catRel = Array.isArray(row.categories) ? row.categories[0] : row.categories;

  return {
    id: row.id,
    txnDate: row.txn_date,
    accountName: accRel?.name ?? '',
    direction: row.direction,
    categoryName: row.transfer_group_id ? 'Transfer' : (catRel?.name ?? 'Uncategorized'),
    note: row.note,
    status: row.status,
    transferGroupId: row.transfer_group_id,
    amountPaise: row.amount_paise,
  };
}

export async function fetchTransactionsExportDataset(
  supabase: SupabaseClient<Database>,
  workspaceId: string,
  queryParams: ExportTransactionsQuery,
): Promise<TransactionsExportDataset> {
  const { data: wsRow } = await supabase
    .from('workspaces')
    .select('name')
    .eq('id', workspaceId)
    .single();

  const items: ExportTransactionItem[] = [];
  let offset = 0;

  while (offset < EXPORT_MAX_ROWS) {
    let q = supabase
      .from('transactions')
      .select(
        'id, txn_date, direction, amount_paise, note, status, transfer_group_id, accounts(name), categories(name)',
      )
      .eq('workspace_id', workspaceId)
      .order('txn_date', { ascending: true })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + EXPORT_BATCH_SIZE - 1);

    if (queryParams.from) q = q.gte('txn_date', queryParams.from);
    if (queryParams.to) q = q.lte('txn_date', queryParams.to);
    if (queryParams.accountId) q = q.eq('account_id', queryParams.accountId);
    if (queryParams.categoryId) q = q.eq('category_id', queryParams.categoryId);
    if (queryParams.direction) q = q.eq('direction', queryParams.direction);
    if (!queryParams.includeVoided) q = q.eq('status', 'active');

    const { data, error } = await q;
    if (error) {
      throw error;
    }

    const batch = ((data ?? []) as unknown as RawTxnSelectRow[]).map(mapExportRow);
    items.push(...batch);
    if (batch.length < EXPORT_BATCH_SIZE) {
      break;
    }
    offset += EXPORT_BATCH_SIZE;
  }

  let includeRunningBalance = false;
  if (queryParams.accountId) {
    includeRunningBalance = true;
    const { data: accRow } = await supabase
      .from('accounts')
      .select('opening_balance_paise')
      .eq('id', queryParams.accountId)
      .eq('workspace_id', workspaceId)
      .single();

    let priorNet = accRow?.opening_balance_paise ?? 0;
    if (queryParams.from) {
      const { data: priorTxns } = await supabase
        .from('transactions')
        .select('direction, amount_paise')
        .eq('workspace_id', workspaceId)
        .eq('account_id', queryParams.accountId)
        .eq('status', 'active')
        .lt('txn_date', queryParams.from);

      for (const t of priorTxns ?? []) {
        priorNet += t.direction === 'in' ? t.amount_paise : -t.amount_paise;
      }
    }

    let running = priorNet;
    for (const item of items) {
      if (item.status === 'active') {
        running += item.direction === 'in' ? item.amountPaise : -item.amountPaise;
      }
      item.runningBalancePaise = running;
    }
  }

  let totalInPaise = 0;
  let totalOutPaise = 0;
  for (const item of items) {
    if (item.status === 'active' && item.transferGroupId === null) {
      if (item.direction === 'in') totalInPaise += item.amountPaise;
      else totalOutPaise += item.amountPaise;
    }
  }

  return {
    workspaceName: wsRow?.name ?? 'Ledgr',
    from: queryParams.from ?? 'All',
    to: queryParams.to ?? 'All',
    includeRunningBalance,
    items,
    totalInPaise,
    totalOutPaise,
    netPaise: totalInPaise - totalOutPaise,
  };
}

export async function buildTransactionsWorkbookBuffer(
  dataset: TransactionsExportDataset,
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Ledgr';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Transactions', {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  sheet.addRow([`${dataset.workspaceName} — Transactions Report`]).font = { bold: true, size: 14 };
  sheet.addRow([`Period: ${dataset.from} to ${dataset.to}`]);
  sheet.addRow([]);

  const headers = [
    'Date',
    'Account',
    'Direction',
    'Category',
    'Note',
    'Status',
    'Amount (INR)',
    ...(dataset.includeRunningBalance ? ['Running Balance (INR)'] : []),
  ];

  const headerRow = sheet.addRow(headers);
  headerRow.font = { bold: true };
  sheet.autoFilter = {
    from: { row: 4, column: 1 },
    to: { row: 4, column: headers.length },
  };

  for (const item of dataset.items) {
    const signedPaise = item.direction === 'in' ? item.amountPaise : -item.amountPaise;
    const rowValues: (string | number)[] = [
      item.txnDate,
      item.accountName,
      item.direction === 'in' ? 'Money In' : 'Money Out',
      item.categoryName,
      item.note,
      item.status,
      paiseToRupeesNumber(signedPaise),
    ];

    if (dataset.includeRunningBalance && item.runningBalancePaise !== undefined) {
      rowValues.push(paiseToRupeesNumber(item.runningBalancePaise));
    }

    const added = sheet.addRow(rowValues);
    added.getCell(7).numFmt = EXCEL_INR_NUMFMT;
    if (dataset.includeRunningBalance) {
      added.getCell(8).numFmt = EXCEL_INR_NUMFMT;
    }
  }

  sheet.columns = [
    { width: 14 },
    { width: 18 },
    { width: 13 },
    { width: 18 },
    { width: 32 },
    { width: 10 },
    { width: 18 },
    ...(dataset.includeRunningBalance ? [{ width: 22 }] : []),
  ];

  const summarySheet = workbook.addWorksheet('Summary');
  summarySheet.addRow([`${dataset.workspaceName} — Summary`]).font = { bold: true, size: 13 };
  summarySheet.addRow(['Period', `${dataset.from} to ${dataset.to}`]);
  summarySheet.addRow(['Total Money In (INR)', paiseToRupeesNumber(dataset.totalInPaise)]);
  summarySheet.addRow(['Total Money Out (INR)', paiseToRupeesNumber(dataset.totalOutPaise)]);
  summarySheet.addRow(['Net (INR)', paiseToRupeesNumber(dataset.netPaise)]);
  summarySheet.addRow(['Entries Exported', dataset.items.length]);

  for (const rowIndex of [3, 4, 5]) {
    summarySheet.getRow(rowIndex).getCell(2).numFmt = EXCEL_INR_NUMFMT;
  }
  summarySheet.columns = [{ width: 24 }, { width: 22 }];

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildTransactionsPdfBuffer(
  dataset: TransactionsExportDataset,
): Promise<Buffer> {
  ensurePdfConfigured();

  const generatedAt = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone: BUSINESS_TIMEZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date());

  const tableBody: Content[][] = [
    [
      { text: 'Date', bold: true },
      { text: 'Account', bold: true },
      { text: 'Direction', bold: true },
      { text: 'Category', bold: true },
      { text: 'Note', bold: true },
      { text: 'Amount', bold: true, alignment: 'right' },
    ],
    ...dataset.items.map((item) => [
      { text: item.txnDate, fontSize: 9 },
      { text: item.accountName, fontSize: 9 },
      { text: item.direction === 'in' ? 'In' : 'Out', fontSize: 9 },
      { text: item.categoryName, fontSize: 9 },
      { text: item.note || '-', fontSize: 9 },
      {
        text: formatPaiseInr(item.direction === 'in' ? item.amountPaise : -item.amountPaise),
        fontSize: 9,
        alignment: 'right' as const,
      },
    ]),
  ];

  const docDefinition: PdfDocDefinition = {
    pageSize: 'A4',
    pageMargins: [32, 42, 32, 42],
    defaultStyle: { font: 'Roboto', fontSize: 10 },
    footer: (currentPage: number, pageCount: number) => ({
      text: `Page ${currentPage} of ${pageCount}`,
      alignment: 'right',
      margin: [32, 10, 32, 0],
      fontSize: 8,
    }),
    content: [
      { text: dataset.workspaceName, fontSize: 16, bold: true },
      { text: `Transactions Report (${dataset.from} to ${dataset.to})`, margin: [0, 2, 0, 2] },
      { text: `Generated on: ${generatedAt} IST`, fontSize: 8, margin: [0, 0, 0, 12] },
      {
        table: {
          headerRows: 1,
          widths: [58, 70, 44, 72, '*', 80],
          body: tableBody,
        },
        layout: 'lightHorizontalLines',
      },
      {
        margin: [0, 14, 0, 0],
        columns: [
          { text: `Total In: ${formatPaiseInr(dataset.totalInPaise)}`, bold: true },
          { text: `Total Out: ${formatPaiseInr(dataset.totalOutPaise)}`, bold: true },
          { text: `Net: ${formatPaiseInr(dataset.netPaise)}`, bold: true, alignment: 'right' },
        ],
      },
    ],
  };

  return pdfmake.createPdf(docDefinition).getBuffer();
}

export async function fetchDayBookReportDataset(
  supabase: SupabaseClient<Database>,
  workspaceId: string,
  queryParams: DayBookReportQuery,
): Promise<DayBookExportDataset> {
  const [
    { data: wsRow },
    { data: accountsData },
    { data: summariesData },
    { data: closingsData },
    { data: txnsData },
  ] = await Promise.all([
    supabase.from('workspaces').select('name').eq('id', workspaceId).single(),
    supabase
      .from('accounts')
      .select('id, name, kind, opening_balance_paise, is_active')
      .eq('workspace_id', workspaceId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true }),
    supabase
      .from('daily_summary')
      .select(
        'account_id, summary_date, opening_paise, in_paise, out_paise, expected_closing_paise',
      )
      .eq('workspace_id', workspaceId)
      .lte('summary_date', queryParams.date)
      .order('summary_date', { ascending: false }),
    supabase
      .from('daily_closings')
      .select('account_id, counted_paise, difference_paise, is_closed')
      .eq('workspace_id', workspaceId)
      .eq('closing_date', queryParams.date),
    supabase
      .from('transactions')
      .select(
        'id, txn_date, direction, amount_paise, note, status, transfer_group_id, accounts(name), categories(name)',
      )
      .eq('workspace_id', workspaceId)
      .eq('txn_date', queryParams.date)
      .order('created_at', { ascending: true }),
  ]);

  const closingByAcc = new Map((closingsData ?? []).map((c) => [c.account_id, c]));

  const accounts: DayBookExportAccountRow[] = (accountsData ?? []).map((acc) => {
    const accSummaries = (summariesData ?? []).filter((s) => s.account_id === acc.id);
    const exact = accSummaries.find((s) => s.summary_date === queryParams.date);
    const prior = accSummaries.find((s) => (s.summary_date ?? '') < queryParams.date);
    const carry = prior?.expected_closing_paise ?? acc.opening_balance_paise;

    const openingPaise = exact?.opening_paise ?? carry;
    const inPaise = exact?.in_paise ?? 0;
    const outPaise = exact?.out_paise ?? 0;
    const expectedClosingPaise = exact?.expected_closing_paise ?? carry;
    const closing = closingByAcc.get(acc.id);

    return {
      accountName: acc.name,
      accountKind: acc.kind,
      openingPaise,
      inPaise,
      outPaise,
      expectedClosingPaise,
      countedPaise: closing?.counted_paise ?? null,
      differencePaise: closing?.difference_paise ?? null,
      isClosed: Boolean(closing?.is_closed),
    };
  });

  const entries = ((txnsData ?? []) as unknown as RawTxnSelectRow[]).map(mapExportRow);

  return {
    workspaceName: wsRow?.name ?? 'Ledgr',
    date: queryParams.date,
    accounts,
    entries,
  };
}

export async function buildDayBookWorkbookBuffer(dataset: DayBookExportDataset): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Day Book');

  sheet.addRow([`${dataset.workspaceName} — Day Book (${dataset.date})`]).font = {
    bold: true,
    size: 14,
  };
  sheet.addRow([]);

  const headerRow = sheet.addRow([
    'Account',
    'Opening (INR)',
    'Money In (INR)',
    'Money Out (INR)',
    'Expected Closing (INR)',
    'Counted (INR)',
    'Difference (INR)',
    'Status',
  ]);
  headerRow.font = { bold: true };

  for (const acc of dataset.accounts) {
    const row = sheet.addRow([
      acc.accountName,
      paiseToRupeesNumber(acc.openingPaise),
      paiseToRupeesNumber(acc.inPaise),
      paiseToRupeesNumber(acc.outPaise),
      paiseToRupeesNumber(acc.expectedClosingPaise),
      acc.countedPaise !== null ? paiseToRupeesNumber(acc.countedPaise) : '',
      acc.differencePaise !== null ? paiseToRupeesNumber(acc.differencePaise) : '',
      acc.isClosed ? 'Closed' : 'Open',
    ]);
    for (const col of [2, 3, 4, 5, 6, 7]) {
      const cell = row.getCell(col);
      if (typeof cell.value === 'number') {
        cell.numFmt = EXCEL_INR_NUMFMT;
      }
    }
  }

  sheet.addRow([]);
  const entriesHeader = sheet.addRow([
    'Account',
    'Direction',
    'Category',
    'Note',
    'Status',
    'Amount (INR)',
  ]);
  entriesHeader.font = { bold: true };

  for (const entry of dataset.entries) {
    const signed = entry.direction === 'in' ? entry.amountPaise : -entry.amountPaise;
    const row = sheet.addRow([
      entry.accountName,
      entry.direction === 'in' ? 'Money In' : 'Money Out',
      entry.categoryName,
      entry.note,
      entry.status,
      paiseToRupeesNumber(signed),
    ]);
    row.getCell(6).numFmt = EXCEL_INR_NUMFMT;
  }

  sheet.columns = [
    { width: 18 },
    { width: 16 },
    { width: 16 },
    { width: 16 },
    { width: 20 },
    { width: 16 },
    { width: 16 },
    { width: 12 },
  ];

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildDayBookPdfBuffer(dataset: DayBookExportDataset): Promise<Buffer> {
  ensurePdfConfigured();

  const summaryBody: Content[][] = [
    [
      { text: 'Account', bold: true },
      { text: 'Opening', bold: true, alignment: 'right' },
      { text: 'In', bold: true, alignment: 'right' },
      { text: 'Out', bold: true, alignment: 'right' },
      { text: 'Expected', bold: true, alignment: 'right' },
      { text: 'Counted', bold: true, alignment: 'right' },
      { text: 'Diff', bold: true, alignment: 'right' },
    ],
    ...dataset.accounts.map((acc) => [
      { text: `${acc.accountName} (${acc.isClosed ? 'Closed' : 'Open'})`, fontSize: 9 },
      { text: formatPaiseInr(acc.openingPaise), fontSize: 9, alignment: 'right' as const },
      { text: formatPaiseInr(acc.inPaise), fontSize: 9, alignment: 'right' as const },
      { text: formatPaiseInr(acc.outPaise), fontSize: 9, alignment: 'right' as const },
      { text: formatPaiseInr(acc.expectedClosingPaise), fontSize: 9, alignment: 'right' as const },
      {
        text: acc.countedPaise !== null ? formatPaiseInr(acc.countedPaise) : '-',
        fontSize: 9,
        alignment: 'right' as const,
      },
      {
        text: acc.differencePaise !== null ? formatPaiseInr(acc.differencePaise) : '-',
        fontSize: 9,
        alignment: 'right' as const,
      },
    ]),
  ];

  const entryBody: Content[][] = [
    [
      { text: 'Account', bold: true },
      { text: 'Dir', bold: true },
      { text: 'Category', bold: true },
      { text: 'Note', bold: true },
      { text: 'Amount', bold: true, alignment: 'right' },
    ],
    ...dataset.entries.map((entry) => [
      { text: entry.accountName, fontSize: 9 },
      { text: entry.direction === 'in' ? 'In' : 'Out', fontSize: 9 },
      { text: entry.categoryName, fontSize: 9 },
      { text: entry.note || '-', fontSize: 9 },
      {
        text: formatPaiseInr(entry.direction === 'in' ? entry.amountPaise : -entry.amountPaise),
        fontSize: 9,
        alignment: 'right' as const,
      },
    ]),
  ];

  const docDefinition: PdfDocDefinition = {
    pageSize: 'A4',
    pageMargins: [32, 40, 32, 40],
    defaultStyle: { font: 'Roboto', fontSize: 10 },
    content: [
      { text: dataset.workspaceName, fontSize: 16, bold: true },
      { text: `Day Book Report — ${dataset.date}`, margin: [0, 2, 0, 12] },
      {
        table: { headerRows: 1, widths: ['*', 65, 60, 60, 65, 65, 60], body: summaryBody },
        layout: 'lightHorizontalLines',
      },
      { text: 'Entries', bold: true, margin: [0, 16, 0, 6] },
      {
        table: { headerRows: 1, widths: [75, 36, 85, '*', 80], body: entryBody },
        layout: 'lightHorizontalLines',
      },
    ],
  };

  return pdfmake.createPdf(docDefinition).getBuffer();
}

export interface PartyStatementDataset {
  workspaceName: string;
  partyName: string;
  partyPhone: string;
  partyKind: string;
  creditGivenPaise: number;
  paymentReceivedPaise: number;
  outstandingPaise: number;
  entries: Array<{
    entryDate: string;
    kind: string;
    note: string;
    amountPaise: number;
    runningOutstandingPaise: number;
  }>;
}

export async function fetchPartyStatementDataset(
  supabase: SupabaseClient<Database>,
  workspaceId: string,
  partyId: string,
): Promise<PartyStatementDataset> {
  const [{ data: wsRow }, { data: partyRow }, { data: entriesData }] = await Promise.all([
    supabase.from('workspaces').select('name').eq('id', workspaceId).single(),
    supabase
      .from('parties')
      .select('name, phone, kind')
      .eq('id', partyId)
      .eq('workspace_id', workspaceId)
      .single(),
    supabase
      .from('party_entries')
      .select('entry_date, kind, amount_paise, note')
      .eq('workspace_id', workspaceId)
      .eq('party_id', partyId)
      .eq('status', 'active')
      .order('entry_date', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  let creditGivenPaise = 0;
  let paymentReceivedPaise = 0;
  let running = 0;

  const entries = (entriesData ?? []).map((e) => {
    if (e.kind === 'payment_received') {
      paymentReceivedPaise += e.amount_paise;
      running -= e.amount_paise;
    } else {
      creditGivenPaise += e.amount_paise;
      running += e.amount_paise;
    }
    return {
      entryDate: e.entry_date,
      kind: e.kind === 'payment_received' ? 'Payment Received' : 'Credit Given',
      note: e.note,
      amountPaise: e.amount_paise,
      runningOutstandingPaise: running,
    };
  });

  return {
    workspaceName: wsRow?.name ?? 'Ledgr',
    partyName: partyRow?.name ?? 'Party',
    partyPhone: partyRow?.phone ?? '',
    partyKind: partyRow?.kind ?? 'customer',
    creditGivenPaise,
    paymentReceivedPaise,
    outstandingPaise: creditGivenPaise - paymentReceivedPaise,
    entries,
  };
}

export async function buildPartyStatementPdfBuffer(
  dataset: PartyStatementDataset,
): Promise<Buffer> {
  ensurePdfConfigured();

  const tableBody: Content[][] = [
    [
      { text: 'Date', bold: true },
      { text: 'Type', bold: true },
      { text: 'Note', bold: true },
      { text: 'Amount', bold: true, alignment: 'right' },
      { text: 'Balance', bold: true, alignment: 'right' },
    ],
    ...dataset.entries.map((entry) => [
      { text: entry.entryDate, fontSize: 9 },
      { text: entry.kind, fontSize: 9 },
      { text: entry.note || '-', fontSize: 9 },
      { text: formatPaiseInr(entry.amountPaise), fontSize: 9, alignment: 'right' as const },
      {
        text: formatPaiseInr(entry.runningOutstandingPaise),
        fontSize: 9,
        alignment: 'right' as const,
      },
    ]),
  ];

  const docDefinition: PdfDocDefinition = {
    pageSize: 'A4',
    pageMargins: [32, 40, 32, 40],
    defaultStyle: { font: 'Roboto', fontSize: 10 },
    content: [
      { text: dataset.workspaceName, fontSize: 16, bold: true },
      {
        text: `Party Statement: ${dataset.partyName}${dataset.partyPhone ? ` (${dataset.partyPhone})` : ''}`,
        margin: [0, 2, 0, 12],
      },
      {
        table: { headerRows: 1, widths: [65, 95, '*', 80, 80], body: tableBody },
        layout: 'lightHorizontalLines',
      },
      {
        margin: [0, 14, 0, 0],
        columns: [
          { text: `Credit Given: ${formatPaiseInr(dataset.creditGivenPaise)}`, bold: true },
          { text: `Received: ${formatPaiseInr(dataset.paymentReceivedPaise)}`, bold: true },
          {
            text: `Outstanding: ${formatPaiseInr(dataset.outstandingPaise)}`,
            bold: true,
            alignment: 'right',
          },
        ],
      },
    ],
  };

  return pdfmake.createPdf(docDefinition).getBuffer();
}
