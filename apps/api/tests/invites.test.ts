import { API_ERROR_CODES, API_ROUTES, HTTP_STATUS } from '@ledgr/shared';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockAdminInsert = vi.fn();

vi.mock('../src/lib/supabase.js', () => ({
  createUserClient: () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  }),
}));

vi.mock('../src/lib/admin.js', () => ({
  getAdminClient: () => ({
    from: () => ({
      insert: mockAdminInsert,
    }),
  }),
}));

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';

function makeRoleLookup(role: string) {
  return {
    select: () => ({
      eq: () => ({
        eq: () => ({
          maybeSingle: () => Promise.resolve({ data: { role }, error: null }),
        }),
      }),
    }),
  };
}

describe('Invites API', () => {
  const app = createApp({ corsOrigins: 'http://localhost:5173', nodeEnv: 'test' });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 without auth token', async () => {
    const res = await request(app)
      .post(API_ROUTES.INVITES(WORKSPACE_ID))
      .send({ email: 'staff@ledgr.test', role: 'staff' });
    expect(res.status).toBe(HTTP_STATUS.UNAUTHORIZED);
  });

  it('returns 403 when non-owner (admin) tries to invite', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: USER_ID, email: 'admin@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation(() => makeRoleLookup('admin'));

    const res = await request(app)
      .post(API_ROUTES.INVITES(WORKSPACE_ID))
      .set('Authorization', 'Bearer token')
      .send({ email: 'staff@ledgr.test', role: 'staff' });

    expect(res.status).toBe(HTTP_STATUS.FORBIDDEN);
  });

  it('returns 400 if trying to invite with owner role', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: USER_ID, email: 'owner@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation(() => makeRoleLookup('owner'));

    const res = await request(app)
      .post(API_ROUTES.INVITES(WORKSPACE_ID))
      .set('Authorization', 'Bearer token')
      .send({ email: 'other@ledgr.test', role: 'owner' });

    expect(res.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(res.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);
  });

  it('creates hashed invite and returns invite link for owner', async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: USER_ID, email: 'owner@ledgr.test' } },
      error: null,
    });
    mockFrom.mockImplementation(() => makeRoleLookup('owner'));
    mockAdminInsert.mockImplementation(
      (row: { token_hash: string; email: string; role: string }) => {
        expect(row.token_hash).toMatch(/^[a-f0-9]{64}$/);
        return {
          select: () => ({
            single: () =>
              Promise.resolve({
                data: {
                  id: '33333333-3333-4333-8333-333333333333',
                  email: row.email,
                  role: row.role,
                  expires_at: '2026-12-22T00:00:00Z',
                },
                error: null,
              }),
          }),
        };
      },
    );

    const res = await request(app)
      .post(API_ROUTES.INVITES(WORKSPACE_ID))
      .set('Authorization', 'Bearer token')
      .send({ email: 'Staff@Ledgr.Test', role: 'staff' });

    expect(res.status).toBe(HTTP_STATUS.CREATED);
    expect(res.body.email).toBe('staff@ledgr.test');
    expect(res.body.inviteUrl).toContain('/accept-invite?token=');
  });
});
