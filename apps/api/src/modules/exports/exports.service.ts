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

const PDF_COLORS = {
  BRAND: '#0F766E',
  INK: '#0F172A',
  MUTED: '#64748B',
  BORDER: '#CBD5E1',
  GRID: '#E2E8F0',
  SURFACE: '#F8FAFC',
  ZEBRA: '#F8FAFC',
  WHITE: '#FFFFFF',
  IN: '#059669',
  OUT: '#E11D48',
  WARN: '#B45309',
} as const;

const PDF_PAGE_MARGINS: [number, number, number, number] = [28, 34, 28, 42];
const PDF_CONTENT_WIDTH = 539;

function formatIstTimestamp(): string {
  return new Intl.DateTimeFormat(DEFAULT_LOCALE, {
    timeZone: BUSINESS_TIMEZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date());
}

function buildPdfHeader(workspaceName: string, reportTitle: string, subtitle: string): Content[] {
  return [
    {
      canvas: [
        {
          type: 'rect',
          x: 0,
          y: 0,
          w: PDF_CONTENT_WIDTH,
          h: 4,
          color: PDF_COLORS.BRAND,
        },
      ],
      margin: [0, 0, 0, 10],
    },
    {
      columns: [
        {
          width: '*',
          stack: [
            { text: workspaceName, fontSize: 17, bold: true, color: PDF_COLORS.INK },
            {
              text: reportTitle,
              fontSize: 10.5,
              bold: true,
              color: PDF_COLORS.BRAND,
              margin: [0, 2, 0, 1],
            },
            { text: subtitle, fontSize: 8.5, color: PDF_COLORS.MUTED },
          ],
        },
        {
          width: 150,
          stack: [
            {
              text: 'LEDGR',
              fontSize: 13,
              bold: true,
              color: PDF_COLORS.BRAND,
              alignment: 'right',
            },
            { text: 'Digital Cash Book', fontSize: 8, color: PDF_COLORS.MUTED, alignment: 'right' },
            {
              text: `${formatIstTimestamp()} IST`,
              fontSize: 7.5,
              color: PDF_COLORS.MUTED,
              alignment: 'right',
              margin: [0, 3, 0, 0],
            },
          ],
        },
      ],
      margin: [0, 0, 0, 10],
    },
    {
      canvas: [
        {
          type: 'line',
          x1: 0,
          y1: 0,
          x2: PDF_CONTENT_WIDTH,
          y2: 0,
          lineWidth: 0.75,
          lineColor: PDF_COLORS.GRID,
        },
      ],
      margin: [0, 0, 0, 12],
    },
  ];
}

function buildPdfFooter(currentPage: number, pageCount: number): Content {
  return {
    margin: [28, 8, 28, 0],
    stack: [
      {
        canvas: [
          {
            type: 'line',
            x1: 0,
            y1: 0,
            x2: PDF_CONTENT_WIDTH,
            y2: 0,
            lineWidth: 0.5,
            lineColor: PDF_COLORS.GRID,
          },
        ],
        margin: [0, 0, 0, 6],
      },
      {
        columns: [
          {
            text: 'Ledgr • Verified Paise Ledger',
            fontSize: 8,
            color: PDF_COLORS.MUTED,
          },
          {
            text: `Page ${currentPage} of ${pageCount}`,
            fontSize: 8,
            color: PDF_COLORS.MUTED,
            alignment: 'right',
          },
        ],
      },
    ],
  };
}

function buildKpiStrip(cards: Array<{ label: string; value: string; color?: string }>): Content {
  return {
    margin: [0, 0, 0, 14],
    table: {
      widths: cards.map(() => '*'),
      body: [
        cards.map((card) => ({
          stack: [
            {
              text: card.label.toUpperCase(),
              fontSize: 7.5,
              bold: true,
              color: PDF_COLORS.MUTED,
              margin: [0, 0, 0, 3],
            },
            {
              text: card.value,
              fontSize: 12,
              bold: true,
              color: card.color ?? PDF_COLORS.INK,
            },
          ],
        })),
      ],
    },
    layout: {
      hLineWidth: () => 0.75,
      vLineWidth: () => 0.75,
      hLineColor: () => PDF_COLORS.GRID,
      vLineColor: () => PDF_COLORS.GRID,
      fillColor: () => PDF_COLORS.SURFACE,
      paddingLeft: () => 10,
      paddingRight: () => 10,
      paddingTop: () => 8,
      paddingBottom: () => 8,
    },
  };
}

const LEDGER_TABLE_LAYOUT = {
  hLineWidth: (rowIndex: number, node: { table: { body: unknown[] } }) =>
    rowIndex === 0 || rowIndex === 1 || rowIndex === node.table.body.length ? 0.75 : 0.5,
  vLineWidth: () => 0,
  hLineColor: (rowIndex: number) => (rowIndex <= 1 ? PDF_COLORS.BRAND : PDF_COLORS.GRID),
  fillColor: (rowIndex: number) => {
    if (rowIndex === 0) return PDF_COLORS.BRAND;
    return rowIndex % 2 === 0 ? PDF_COLORS.ZEBRA : null;
  },
  paddingLeft: () => 6,
  paddingRight: () => 6,
  paddingTop: () => 6,
  paddingBottom: () => 6,
};

function makeTableHeaderCell(label: string, alignment: 'left' | 'right' = 'left'): Content {
  return {
    text: label,
    bold: true,
    fontSize: 8.5,
    color: PDF_COLORS.WHITE,
    alignment,
  };
}

function buildEmptyTableNotice(message: string): Content {
  return {
    margin: [0, 4, 0, 0],
    table: {
      widths: ['*'],
      body: [
        [
          {
            text: message,
            alignment: 'center',
            color: PDF_COLORS.MUTED,
            fontSize: 9,
            margin: [0, 10, 0, 10],
          },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0.75,
      vLineWidth: () => 0.75,
      hLineColor: () => PDF_COLORS.GRID,
      vLineColor: () => PDF_COLORS.GRID,
      fillColor: () => PDF_COLORS.SURFACE,
    },
  };
}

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

  const headers: Content[] = [
    makeTableHeaderCell('Date'),
    makeTableHeaderCell('Account'),
    makeTableHeaderCell('Mode'),
    makeTableHeaderCell('Category'),
    makeTableHeaderCell('Note'),
    makeTableHeaderCell('Amount', 'right'),
    ...(dataset.includeRunningBalance ? [makeTableHeaderCell('Balance', 'right')] : []),
  ];

  const rows: Content[][] = dataset.items.map((item) => {
    const isVoid = item.status === 'void';
    const isTransfer = item.transferGroupId !== null;
    const amountColor = isVoid
      ? PDF_COLORS.MUTED
      : item.direction === 'in'
        ? PDF_COLORS.IN
        : PDF_COLORS.OUT;
    const signedFormatted =
      item.direction === 'in'
        ? `+${formatPaiseInr(item.amountPaise)}`
        : `-${formatPaiseInr(item.amountPaise)}`;

    const row: Content[] = [
      {
        text: item.txnDate,
        fontSize: 8.5,
        color: isVoid ? PDF_COLORS.MUTED : PDF_COLORS.INK,
        decoration: isVoid ? 'lineThrough' : undefined,
      },
      {
        text: item.accountName,
        fontSize: 8.5,
        color: isVoid ? PDF_COLORS.MUTED : PDF_COLORS.INK,
      },
      {
        text: isVoid ? 'Void' : isTransfer ? 'Transfer' : item.direction === 'in' ? 'In' : 'Out',
        fontSize: 8.5,
        bold: !isVoid && !isTransfer,
        color: isVoid ? PDF_COLORS.WARN : isTransfer ? PDF_COLORS.MUTED : amountColor,
      },
      {
        text: item.categoryName,
        fontSize: 8.5,
        color: isVoid ? PDF_COLORS.MUTED : PDF_COLORS.INK,
      },
      {
        text: item.note || '-',
        fontSize: 8.5,
        color: isVoid ? PDF_COLORS.MUTED : PDF_COLORS.INK,
      },
      {
        text: signedFormatted,
        fontSize: 8.5,
        bold: !isVoid,
        color: amountColor,
        alignment: 'right',
        decoration: isVoid ? 'lineThrough' : undefined,
      },
    ];

    if (dataset.includeRunningBalance) {
      row.push({
        text:
          item.runningBalancePaise !== undefined ? formatPaiseInr(item.runningBalancePaise) : '-',
        fontSize: 8.5,
        color: PDF_COLORS.INK,
        alignment: 'right',
      });
    }

    return row;
  });

  const widths = dataset.includeRunningBalance
    ? [56, 62, 42, 66, '*', 72, 72]
    : [58, 70, 44, 72, '*', 82];

  const docDefinition: PdfDocDefinition = {
    pageSize: 'A4',
    pageMargins: PDF_PAGE_MARGINS,
    defaultStyle: { font: 'Roboto', fontSize: 9.5, color: PDF_COLORS.INK },
    footer: buildPdfFooter,
    content: [
      ...buildPdfHeader(
        dataset.workspaceName,
        'Transactions Ledger Statement',
        `Period: ${dataset.from} to ${dataset.to}`,
      ),
      buildKpiStrip([
        {
          label: 'Total Money In',
          value: formatPaiseInr(dataset.totalInPaise),
          color: PDF_COLORS.IN,
        },
        {
          label: 'Total Money Out',
          value: formatPaiseInr(dataset.totalOutPaise),
          color: PDF_COLORS.OUT,
        },
        {
          label: 'Net Cash Flow',
          value: formatPaiseInr(dataset.netPaise),
          color: dataset.netPaise >= 0 ? PDF_COLORS.IN : PDF_COLORS.OUT,
        },
        { label: 'Entries', value: String(dataset.items.length), color: PDF_COLORS.INK },
      ]),
      dataset.items.length === 0
        ? buildEmptyTableNotice('No transactions matched this date range and filter.')
        : {
            table: {
              headerRows: 1,
              widths,
              body: [headers, ...rows],
            },
            layout: LEDGER_TABLE_LAYOUT,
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

  let totalOpening = 0;
  let totalIn = 0;
  let totalOut = 0;
  let totalClosing = 0;
  for (const acc of dataset.accounts) {
    totalOpening += acc.openingPaise;
    totalIn += acc.inPaise;
    totalOut += acc.outPaise;
    totalClosing += acc.expectedClosingPaise;
  }

  const summaryBody: Content[][] = [
    [
      makeTableHeaderCell('Account'),
      makeTableHeaderCell('Status'),
      makeTableHeaderCell('Opening', 'right'),
      makeTableHeaderCell('In', 'right'),
      makeTableHeaderCell('Out', 'right'),
      makeTableHeaderCell('Expected', 'right'),
      makeTableHeaderCell('Counted', 'right'),
      makeTableHeaderCell('Variance', 'right'),
    ],
    ...dataset.accounts.map((acc) => {
      const diffColor =
        acc.differencePaise === null
          ? PDF_COLORS.MUTED
          : acc.differencePaise === 0
            ? PDF_COLORS.IN
            : PDF_COLORS.WARN;
      return [
        { text: acc.accountName, fontSize: 8.5, bold: true },
        {
          text: acc.isClosed ? 'CLOSED' : 'OPEN',
          fontSize: 7.5,
          bold: true,
          color: acc.isClosed ? PDF_COLORS.BRAND : PDF_COLORS.WARN,
        },
        { text: formatPaiseInr(acc.openingPaise), fontSize: 8.5, alignment: 'right' as const },
        {
          text: formatPaiseInr(acc.inPaise),
          fontSize: 8.5,
          color: PDF_COLORS.IN,
          alignment: 'right' as const,
        },
        {
          text: formatPaiseInr(acc.outPaise),
          fontSize: 8.5,
          color: PDF_COLORS.OUT,
          alignment: 'right' as const,
        },
        {
          text: formatPaiseInr(acc.expectedClosingPaise),
          fontSize: 8.5,
          bold: true,
          alignment: 'right' as const,
        },
        {
          text: acc.countedPaise !== null ? formatPaiseInr(acc.countedPaise) : '-',
          fontSize: 8.5,
          alignment: 'right' as const,
        },
        {
          text: acc.differencePaise !== null ? formatPaiseInr(acc.differencePaise) : '-',
          fontSize: 8.5,
          bold: acc.differencePaise !== null,
          color: diffColor,
          alignment: 'right' as const,
        },
      ];
    }),
  ];

  const entryRows: Content[][] = dataset.entries.map((entry) => {
    const isIn = entry.direction === 'in';
    const isVoid = entry.status === 'void';
    return [
      {
        text: entry.accountName,
        fontSize: 8.5,
        color: isVoid ? PDF_COLORS.MUTED : PDF_COLORS.INK,
      },
      {
        text: isVoid ? 'Void' : isIn ? 'In' : 'Out',
        fontSize: 8.5,
        bold: !isVoid,
        color: isVoid ? PDF_COLORS.WARN : isIn ? PDF_COLORS.IN : PDF_COLORS.OUT,
      },
      {
        text: entry.categoryName,
        fontSize: 8.5,
        color: isVoid ? PDF_COLORS.MUTED : PDF_COLORS.INK,
      },
      {
        text: entry.note || '-',
        fontSize: 8.5,
        color: isVoid ? PDF_COLORS.MUTED : PDF_COLORS.INK,
      },
      {
        text: `${isIn ? '+' : '-'}${formatPaiseInr(entry.amountPaise)}`,
        fontSize: 8.5,
        bold: !isVoid,
        color: isVoid ? PDF_COLORS.MUTED : isIn ? PDF_COLORS.IN : PDF_COLORS.OUT,
        alignment: 'right' as const,
        decoration: isVoid ? ('lineThrough' as const) : undefined,
      },
    ];
  });

  const entryBody: Content[][] = [
    [
      makeTableHeaderCell('Account'),
      makeTableHeaderCell('Dir'),
      makeTableHeaderCell('Category'),
      makeTableHeaderCell('Note'),
      makeTableHeaderCell('Amount', 'right'),
    ],
    ...entryRows,
  ];

  const docDefinition: PdfDocDefinition = {
    pageSize: 'A4',
    pageMargins: PDF_PAGE_MARGINS,
    defaultStyle: { font: 'Roboto', fontSize: 9.5, color: PDF_COLORS.INK },
    footer: buildPdfFooter,
    content: [
      ...buildPdfHeader(
        dataset.workspaceName,
        'Daily Cash Book & Closing Report',
        `Business Date: ${dataset.date}`,
      ),
      buildKpiStrip([
        { label: 'Total Opening', value: formatPaiseInr(totalOpening) },
        { label: 'Money In', value: formatPaiseInr(totalIn), color: PDF_COLORS.IN },
        { label: 'Money Out', value: formatPaiseInr(totalOut), color: PDF_COLORS.OUT },
        { label: 'Expected Closing', value: formatPaiseInr(totalClosing), color: PDF_COLORS.BRAND },
      ]),
      {
        text: 'Account Summary',
        fontSize: 10.5,
        bold: true,
        color: PDF_COLORS.INK,
        margin: [0, 0, 0, 6],
      },
      {
        table: {
          headerRows: 1,
          widths: ['*', 44, 58, 54, 54, 60, 58, 54],
          body: summaryBody,
        },
        layout: LEDGER_TABLE_LAYOUT,
      },
      {
        text: `Entries (${dataset.entries.length})`,
        fontSize: 10.5,
        bold: true,
        color: PDF_COLORS.INK,
        margin: [0, 16, 0, 6],
      },
      dataset.entries.length === 0
        ? buildEmptyTableNotice('No entries recorded on this date.')
        : {
            table: { headerRows: 1, widths: [72, 36, 85, '*', 80], body: entryBody },
            layout: LEDGER_TABLE_LAYOUT,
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

  const entryRows: Content[][] = dataset.entries.map((entry) => {
    const isPayment = entry.kind === 'Payment Received';
    return [
      { text: entry.entryDate, fontSize: 8.5 },
      {
        text: entry.kind,
        fontSize: 8.5,
        bold: true,
        color: isPayment ? PDF_COLORS.IN : PDF_COLORS.OUT,
      },
      { text: entry.note || '-', fontSize: 8.5 },
      {
        text: `${isPayment ? '-' : '+'}${formatPaiseInr(entry.amountPaise)}`,
        fontSize: 8.5,
        bold: true,
        color: isPayment ? PDF_COLORS.IN : PDF_COLORS.OUT,
        alignment: 'right' as const,
      },
      {
        text: formatPaiseInr(entry.runningOutstandingPaise),
        fontSize: 8.5,
        bold: true,
        alignment: 'right' as const,
      },
    ];
  });

  const tableBody: Content[][] = [
    [
      makeTableHeaderCell('Date'),
      makeTableHeaderCell('Type'),
      makeTableHeaderCell('Note'),
      makeTableHeaderCell('Amount', 'right'),
      makeTableHeaderCell('Balance', 'right'),
    ],
    ...entryRows,
  ];

  const partyMeta = `${dataset.partyName} (${dataset.partyKind.toUpperCase()})${
    dataset.partyPhone ? ` • ${dataset.partyPhone}` : ''
  }`;

  const docDefinition: PdfDocDefinition = {
    pageSize: 'A4',
    pageMargins: PDF_PAGE_MARGINS,
    defaultStyle: { font: 'Roboto', fontSize: 9.5, color: PDF_COLORS.INK },
    footer: buildPdfFooter,
    content: [
      ...buildPdfHeader(dataset.workspaceName, 'Party Khata Statement', partyMeta),
      buildKpiStrip([
        {
          label: 'Total Credit Given',
          value: formatPaiseInr(dataset.creditGivenPaise),
          color: PDF_COLORS.OUT,
        },
        {
          label: 'Payments Received',
          value: formatPaiseInr(dataset.paymentReceivedPaise),
          color: PDF_COLORS.IN,
        },
        {
          label: dataset.outstandingPaise > 0 ? 'Balance Receivable' : 'Net Status',
          value:
            dataset.outstandingPaise === 0
              ? 'Settled (₹0.00)'
              : formatPaiseInr(dataset.outstandingPaise),
          color: dataset.outstandingPaise > 0 ? PDF_COLORS.WARN : PDF_COLORS.IN,
        },
      ]),
      dataset.entries.length === 0
        ? buildEmptyTableNotice('No active khata entries for this party yet.')
        : {
            table: { headerRows: 1, widths: [65, 96, '*', 80, 82], body: tableBody },
            layout: LEDGER_TABLE_LAYOUT,
          },
    ],
  };

  return pdfmake.createPdf(docDefinition).getBuffer();
}
