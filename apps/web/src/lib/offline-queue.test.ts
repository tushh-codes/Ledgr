import { describe, expect, it, vi } from 'vitest';
import {
  enqueueOfflineTransaction,
  readOfflineQueue,
  syncOfflineQueue,
  type QueuedOfflineTransaction,
} from './offline-queue';

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key) {
      return data.get(key) ?? null;
    },
    key(index) {
      return Array.from(data.keys())[index] ?? null;
    },
    removeItem(key) {
      data.delete(key);
    },
    setItem(key, value) {
      data.set(key, value);
    },
  };
}

const sampleEntry = (id: string): QueuedOfflineTransaction => ({
  id,
  workspaceId: 'ws-1',
  userId: 'user-1',
  queuedAt: '2026-12-15T10:00:00Z',
  input: {
    accountId: 'acc-1',
    direction: 'in',
    amountPaise: 5000,
    categoryId: null,
    partyId: null,
    txnDate: '2026-12-15',
    note: 'Cash sale',
  },
});

describe('offline transaction queue', () => {
  it('enqueues idempotently by client transaction id', () => {
    const storage = createMemoryStorage();
    expect(enqueueOfflineTransaction(sampleEntry('uuid-1'), storage)).toBe(1);
    expect(enqueueOfflineTransaction(sampleEntry('uuid-1'), storage)).toBe(1);
    expect(enqueueOfflineTransaction(sampleEntry('uuid-2'), storage)).toBe(2);
    expect(readOfflineQueue(storage)).toHaveLength(2);
  });

  it('syncs entries idempotently and treats duplicate key 23505 as already synced', async () => {
    const storage = createMemoryStorage();
    enqueueOfflineTransaction(sampleEntry('uuid-1'), storage);
    enqueueOfflineTransaction(sampleEntry('uuid-2'), storage);
    enqueueOfflineTransaction(sampleEntry('uuid-3'), storage);

    const submit = vi
      .fn()
      .mockResolvedValueOnce({ id: 'uuid-1' })
      .mockRejectedValueOnce({ code: '23505' })
      .mockRejectedValueOnce({ code: 'P0001', message: 'Day is closed' });

    const result = await syncOfflineQueue({
      workspaceId: 'ws-1',
      userId: 'user-1',
      submit,
      storage,
    });

    expect(result).toEqual({
      syncedCount: 2,
      conflictCount: 1,
      remainingCount: 0,
    });
    expect(readOfflineQueue(storage)).toHaveLength(0);
  });
});
