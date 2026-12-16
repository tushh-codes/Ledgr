import type { Tables } from '@ledgr/shared';
import { AUDIT_HIDDEN_FIELDS } from '@/config/constants';
import { formatDisplayDate } from '@/lib/date';
import { formatPaise } from '@/lib/money';

export type AuditRow = Tables<'audit_log'>;

export interface AuditLookups {
  accountNames: Map<string, string>;
  categoryNames: Map<string, string>;
  partyNames: Map<string, string>;
}

export interface AuditFieldChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

const FIELD_LABELS: Record<string, string> = {
  amount_paise: 'Amount',
  direction: 'Type',
  txn_date: 'Entry date',
  closing_date: 'Closing date',
  entry_date: 'Entry date',
  account_id: 'Account',
  category_id: 'Category',
  party_id: 'Party',
  note: 'Note',
  notes: 'Notes',
  status: 'Status',
  void_reason: 'Void reason',
  reopen_reason: 'Reopen reason',
  counted_paise: 'Counted balance',
  expected_closing_paise: 'Expected closing',
  difference_paise: 'Difference',
  opening_balance_paise: 'Opening balance',
  is_closed: 'Day status',
  is_active: 'Account status',
  closed_at: 'Closed at',
  reopened_at: 'Reopened at',
  voided_at: 'Voided at',
  name: 'Name',
  kind: 'Type',
  phone: 'Phone',
  sort_order: 'Display order',
};

const KIND_LABELS: Record<string, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank: 'Bank',
  other: 'Other',
  income: 'Income',
  expense: 'Expense',
  customer: 'Customer',
  supplier: 'Supplier',
  credit_given: 'Credit Given',
  payment_received: 'Payment Received',
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function formatAuditFieldLabel(field: string): string {
  if (FIELD_LABELS[field]) {
    return FIELD_LABELS[field];
  }
  return field
    .replace(/_paise$/, '')
    .replace(/_id$/, '')
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatAuditFieldValue(
  field: string,
  value: unknown,
  lookups: AuditLookups,
): string {
  if (value === null || value === undefined || value === '') {
    return '—';
  }

  if (field.endsWith('_paise') && typeof value === 'number' && Number.isFinite(value)) {
    return formatPaise(value, { showSign: field === 'difference_paise' });
  }

  if (field === 'account_id') {
    return lookups.accountNames.get(String(value)) ?? 'Account';
  }
  if (field === 'category_id') {
    return lookups.categoryNames.get(String(value)) ?? 'Category';
  }
  if (field === 'party_id') {
    return lookups.partyNames.get(String(value)) ?? 'Party';
  }
  if (field === 'direction') {
    return value === 'in' ? 'Money In' : 'Money Out';
  }
  if (field === 'is_closed') {
    return value ? 'Closed' : 'Open';
  }
  if (field === 'is_active') {
    return value ? 'Active' : 'Archived';
  }
  if (field === 'status') {
    return value === 'void' ? 'Voided' : 'Active';
  }
  if (field === 'kind' && typeof value === 'string') {
    return KIND_LABELS[value] ?? value;
  }

  if (typeof value === 'string') {
    if (ISO_DATE_RE.test(value)) {
      return formatDisplayDate(value);
    }
    if (field.endsWith('_at')) {
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
    return value;
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  return String(value);
}

/**
 * Extracts human-readable field rows comparing Before and After snapshots,
 * hiding internal database IDs and timestamps not helpful to business users.
 */
export function buildAuditFieldDiffs(log: AuditRow, lookups: AuditLookups): AuditFieldChange[] {
  const beforeRec = asRecord(log.before);
  const afterRec = asRecord(log.after);
  const isSnapshotOnly = log.action === 'insert' || log.action === 'delete';

  const keys = Array.from(new Set([...Object.keys(beforeRec), ...Object.keys(afterRec)])).filter(
    (key) => !(AUDIT_HIDDEN_FIELDS as readonly string[]).includes(key),
  );

  const changes: AuditFieldChange[] = [];
  for (const field of keys) {
    const beforeVal = beforeRec[field];
    const afterVal = afterRec[field];

    if (!isSnapshotOnly && JSON.stringify(beforeVal) === JSON.stringify(afterVal)) {
      continue;
    }

    if (
      isSnapshotOnly &&
      (beforeVal === null || beforeVal === undefined) &&
      (afterVal === null || afterVal === undefined || afterVal === '')
    ) {
      continue;
    }

    changes.push({
      field,
      label: formatAuditFieldLabel(field),
      before: formatAuditFieldValue(field, beforeVal, lookups),
      after: formatAuditFieldValue(field, afterVal, lookups),
    });
  }

  return changes;
}

/**
 * Produces a concise, plain-English summary of an audit log row for tabular display.
 */
export function buildAuditSummary(log: AuditRow, lookups: AuditLookups): string {
  const beforeRec = asRecord(log.before);
  const afterRec = asRecord(log.after);
  const data = Object.keys(afterRec).length > 0 ? afterRec : beforeRec;

  if (log.entity_type === 'transactions') {
    const dir = data.direction === 'in' ? 'Money In' : 'Money Out';
    const amount =
      typeof data.amount_paise === 'number' ? formatPaise(data.amount_paise) : undefined;
    const account = data.account_id
      ? (lookups.accountNames.get(String(data.account_id)) ?? 'Account')
      : undefined;
    const category = data.category_id
      ? lookups.categoryNames.get(String(data.category_id))
      : undefined;
    const note = typeof data.note === 'string' && data.note.trim() ? data.note.trim() : undefined;
    const voidReason =
      typeof data.void_reason === 'string' && data.void_reason.trim()
        ? data.void_reason.trim()
        : undefined;

    if (log.action === 'void') {
      const parts = [
        amount ? `${dir} ${amount}` : dir,
        account,
        voidReason ? `Reason: ${voidReason}` : undefined,
      ];
      return parts.filter(Boolean).join(' · ');
    }

    if (log.action === 'update') {
      const diffs = buildAuditFieldDiffs(log, lookups);
      if (diffs.length > 0) {
        return diffs
          .slice(0, 2)
          .map((d) => `${d.label}: ${d.before} → ${d.after}`)
          .join(' · ');
      }
    }

    return [amount ? `${dir} ${amount}` : dir, account, category, note].filter(Boolean).join(' · ');
  }

  if (log.entity_type === 'daily_closings') {
    const account = data.account_id
      ? (lookups.accountNames.get(String(data.account_id)) ?? 'Account')
      : undefined;
    const date =
      typeof data.closing_date === 'string' && ISO_DATE_RE.test(data.closing_date)
        ? formatDisplayDate(data.closing_date)
        : undefined;

    if (log.action === 'reopen') {
      const reason =
        typeof data.reopen_reason === 'string' && data.reopen_reason.trim()
          ? data.reopen_reason.trim()
          : undefined;
      return [account, date, reason ? `Reason: ${reason}` : undefined].filter(Boolean).join(' · ');
    }

    const counted =
      typeof data.counted_paise === 'number'
        ? `Counted ${formatPaise(data.counted_paise)}`
        : undefined;
    const diff =
      typeof data.difference_paise === 'number'
        ? data.difference_paise === 0
          ? 'Balanced'
          : `Diff ${formatPaise(data.difference_paise, { showSign: true })}`
        : undefined;
    return [account, date, counted, diff].filter(Boolean).join(' · ');
  }

  if (log.entity_type === 'accounts') {
    const name = typeof data.name === 'string' ? data.name : undefined;
    if (log.action === 'update') {
      const diffs = buildAuditFieldDiffs(log, lookups);
      if (diffs.length > 0) {
        return [name, ...diffs.slice(0, 2).map((d) => `${d.label}: ${d.before} → ${d.after}`)]
          .filter(Boolean)
          .join(' · ');
      }
    }
    const kind = typeof data.kind === 'string' ? (KIND_LABELS[data.kind] ?? data.kind) : undefined;
    const opening =
      typeof data.opening_balance_paise === 'number'
        ? `Opening ${formatPaise(data.opening_balance_paise)}`
        : undefined;
    return [name, kind, opening].filter(Boolean).join(' · ');
  }

  if (log.entity_type === 'categories') {
    const name = typeof data.name === 'string' ? data.name : undefined;
    const kind = typeof data.kind === 'string' ? (KIND_LABELS[data.kind] ?? data.kind) : undefined;
    return [name, kind].filter(Boolean).join(' · ');
  }

  if (log.entity_type === 'parties') {
    const name = typeof data.name === 'string' ? data.name : undefined;
    const kind = typeof data.kind === 'string' ? (KIND_LABELS[data.kind] ?? data.kind) : undefined;
    return [name, kind].filter(Boolean).join(' · ');
  }

  if (log.entity_type === 'party_entries') {
    const party = data.party_id
      ? (lookups.partyNames.get(String(data.party_id)) ?? 'Party')
      : undefined;
    const kind = typeof data.kind === 'string' ? (KIND_LABELS[data.kind] ?? data.kind) : undefined;
    const amount =
      typeof data.amount_paise === 'number' ? formatPaise(data.amount_paise) : undefined;
    const note = typeof data.note === 'string' && data.note.trim() ? data.note.trim() : undefined;
    return [party, kind, amount, note].filter(Boolean).join(' · ');
  }

  const diffs = buildAuditFieldDiffs(log, lookups);
  return diffs.length > 0
    ? diffs
        .slice(0, 2)
        .map((d) => `${d.label}: ${d.after}`)
        .join(' · ')
    : log.entity_type;
}
