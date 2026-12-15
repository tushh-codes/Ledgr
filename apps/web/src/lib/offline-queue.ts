import type { CreateTransactionInput } from '@ledgr/shared';
import { STORAGE_KEYS } from '@/config/constants';

export interface QueuedOfflineTransaction {
  id: string;
  workspaceId: string;
  userId: string;
  input: CreateTransactionInput;
  queuedAt: string;
}

function getSafeStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readOfflineQueue(storage?: Storage): QueuedOfflineTransaction[] {
  const store = getSafeStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(STORAGE_KEYS.OFFLINE_QUEUE);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as QueuedOfflineTransaction[]) : [];
  } catch {
    return [];
  }
}

function writeOfflineQueue(items: QueuedOfflineTransaction[], storage?: Storage): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    if (items.length === 0) {
      store.removeItem(STORAGE_KEYS.OFFLINE_QUEUE);
    } else {
      store.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify(items));
    }
  } catch {
    // Ignore storage quota errors in restricted contexts.
  }
}

export function enqueueOfflineTransaction(
  entry: QueuedOfflineTransaction,
  storage?: Storage,
): number {
  const current = readOfflineQueue(storage);
  const exists = current.some((item) => item.id === entry.id);
  const next = exists ? current : [...current, entry];
  writeOfflineQueue(next, storage);
  return next.length;
}

export function createQueuedOfflineTransaction(
  workspaceId: string,
  userId: string,
  input: CreateTransactionInput,
): QueuedOfflineTransaction {
  return {
    id: crypto.randomUUID(),
    workspaceId,
    userId,
    input,
    queuedAt: new Date().toISOString(),
  };
}

function isDuplicateKeyError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const code = (error as { code?: string }).code;
  return code === '23505';
}

function isNetworkFailure(error: unknown): boolean {
  if (error instanceof TypeError) return true;
  if (typeof error === 'object' && error !== null) {
    const msg = String((error as { message?: string }).message ?? '').toLowerCase();
    return msg.includes('network') || msg.includes('failed to fetch') || msg.includes('offline');
  }
  return false;
}

export async function syncOfflineQueue(params: {
  workspaceId: string;
  userId: string;
  submit: (payload: CreateTransactionInput & { id: string }) => Promise<unknown>;
  storage?: Storage;
}): Promise<{ syncedCount: number; conflictCount: number; remainingCount: number }> {
  const all = readOfflineQueue(params.storage);
  const remaining: QueuedOfflineTransaction[] = [];
  let syncedCount = 0;
  let conflictCount = 0;

  for (const item of all) {
    if (item.workspaceId !== params.workspaceId || item.userId !== params.userId) {
      remaining.push(item);
      continue;
    }

    try {
      await params.submit({ ...item.input, id: item.id });
      syncedCount += 1;
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        syncedCount += 1;
      } else if (isNetworkFailure(error)) {
        remaining.push(item);
      } else {
        // Server rejected entry (e.g., closed day or staff backdate limit); discard and surface conflict.
        conflictCount += 1;
      }
    }
  }

  writeOfflineQueue(remaining, params.storage);
  return {
    syncedCount,
    conflictCount,
    remainingCount: remaining.filter(
      (item) => item.workspaceId === params.workspaceId && item.userId === params.userId,
    ).length,
  };
}
