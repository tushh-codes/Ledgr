import { describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/config/constants';
import {
  createQueuedOfflineTransaction,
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

const sampleEntry = (
  id: string,
  workspaceId = 'ws-1',
  userId = 'user-1',
): QueuedOfflineTransaction => ({
  id,
  workspaceId,
  userId,
  queuedAt: '2026-12-16T10:00:00Z',
  input: {
    accountId: 'acc-1',
    direction: 'in',
    amountPaise: 5000,
    categoryId: null,
    partyId: null,
    txnDate: '2026-12-16',
    note: 'Cash sale',
  },
});

describe('offline transaction queue', () => {
  it('enqueues idempotently by client transaction UUID and generates unique UUIDs', () => {
    const storage = createMemoryStorage();
    expect(enqueueOfflineTransaction(sampleEntry('uuid-1'), storage)).toBe(1);
    expect(enqueueOfflineTransaction(sampleEntry('uuid-1'), storage)).toBe(1);
    expect(enqueueOfflineTransaction(sampleEntry('uuid-2'), storage)).toBe(2);
    expect(readOfflineQueue(storage)).toHaveLength(2);

    const generated = createQueuedOfflineTransaction('ws-1', 'user-1', sampleEntry('x').input);
    expect(generated.id).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('handles corrupted localStorage JSON and storage write failures safely', () => {
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, '{broken-json');
    expect(readOfflineQueue(storage)).toEqual([]);

    storage.setItem(STORAGE_KEYS.OFFLINE_QUEUE, JSON.stringify({ not: 'an-array' }));
    expect(readOfflineQueue(storage)).toEqual([]);

    const brokenStorage: Storage = {
      ...storage,
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(readOfflineQueue(brokenStorage)).toEqual([]);
    expect(enqueueOfflineTransaction(sampleEntry('uuid-1'), brokenStorage)).toBe(1);
  });

  it('isolates sync by workspaceId + userId and leaves network failures queued while reporting closed-day conflicts', async () => {
    const storage = createMemoryStorage();
    enqueueOfflineTransaction(sampleEntry('ws1-ok', 'ws-1', 'user-1'), storage);
    enqueueOfflineTransaction(sampleEntry('ws1-dup', 'ws-1', 'user-1'), storage);
    enqueueOfflineTransaction(sampleEntry('ws1-closed', 'ws-1', 'user-1'), storage);
    enqueueOfflineTransaction(sampleEntry('ws1-offline', 'ws-1', 'user-1'), storage);
    enqueueOfflineTransaction(sampleEntry('ws2-other', 'ws-2', 'user-1'), storage);
    enqueueOfflineTransaction(sampleEntry('user2-other', 'ws-1', 'user-2'), storage);

    const submit = vi
      .fn()
      .mockResolvedValueOnce({ id: 'ws1-ok' })
      .mockRejectedValueOnce({ code: '23505' })
      .mockRejectedValueOnce({ code: 'P0001', message: 'This day is closed' })
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));

    const result = await syncOfflineQueue({
      workspaceId: 'ws-1',
      userId: 'user-1',
      submit,
      storage,
    });

    expect(result).toEqual({
      syncedCount: 2,
      conflictCount: 1,
      remainingCount: 1,
    });

    // Should retain ws1-offline + both other workspace/user items untouched.
    const remainingIds = readOfflineQueue(storage).map((i) => i.id);
    expect(remainingIds).toEqual(['ws1-offline', 'ws2-other', 'user2-other']);
  });
});
