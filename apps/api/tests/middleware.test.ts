import { API_ERROR_CODES, API_ROUTES, HTTP_STATUS } from '@ledgr/shared';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { requireAuth } from '../src/middleware/auth.js';
import { AppError, errorHandler, notFoundHandler } from '../src/middleware/error.js';
import { validate } from '../src/middleware/validate.js';
import { requireRole } from '../src/middleware/workspace.js';

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockAdminFrom = vi.fn();

vi.mock('../src/lib/supabase.js', () => ({
  createUserClient: () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
  }),
}));

vi.mock('../src/lib/admin.js', () => ({
  getAdminClient: () => ({
    from: mockAdminFrom,
  }),
}));

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';

function makeMembershipChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {
    select: vi.fn(() => chain),
    eq: vi.fn(() => chain),
    maybeSingle: vi.fn(() => Promise.resolve(result)),
    then: (
      onFulfilled?: (v: { data: unknown; error: unknown }) => unknown,
      onRejected?: (r: unknown) => unknown,
    ) => Promise.resolve(result).then(onFulfilled, onRejected),
  };
  return chain;
}

function buildProtectedTestApp() {
  const app = express();
  app.use(express.json());

  app.get('/owner-only/:wid', requireAuth, requireRole('owner'), (req, res) => {
    res.status(HTTP_STATUS.OK).json({ workspaceId: req.workspaceId, role: req.workspaceRole });
  });

  app.get('/any-member/:wid', requireAuth, requireRole(), (req, res) => {
    res.status(HTTP_STATUS.OK).json({ role: req.workspaceRole });
  });

  app.post(
    '/validated/:id',
    validate({
      params: z.object({ id: z.string().uuid() }),
      query: z.object({ page: z.coerce.number().int().min(1).default(1) }),
      body: z.object({ note: z.string().min(1) }),
    }),
    (req, res) => {
      res.status(HTTP_STATUS.OK).json({ ok: true, params: req.params, body: req.body });
    },
  );

  app.get('/throws-unknown', () => {
    throw new Error('Sensitive database connection string leaked');
  });

  app.get('/throws-app-error', () => {
    throw new AppError(HTTP_STATUS.CONFLICT, API_ERROR_CODES.CONFLICT, 'Day is already closed');
  });

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

describe('API middleware, /health, /api/me, and error serialization', () => {
  const testApp = buildProtectedTestApp();

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_ANON_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  });

  it('rejects missing, non-Bearer, empty Bearer, and expired tokens in requireAuth', async () => {
    const noHeader = await request(testApp).get(`/owner-only/${WORKSPACE_ID}`);
    expect(noHeader.status).toBe(HTTP_STATUS.UNAUTHORIZED);

    const basicHeader = await request(testApp)
      .get(`/owner-only/${WORKSPACE_ID}`)
      .set('Authorization', 'Basic abc123');
    expect(basicHeader.status).toBe(HTTP_STATUS.UNAUTHORIZED);

    const emptyBearer = await request(testApp)
      .get(`/owner-only/${WORKSPACE_ID}`)
      .set('Authorization', 'Bearer   ');
    expect(emptyBearer.status).toBe(HTTP_STATUS.UNAUTHORIZED);
    expect(emptyBearer.body.error.code).toBe(API_ERROR_CODES.UNAUTHORIZED);

    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: { message: 'jwt expired' } });
    const expired = await request(testApp)
      .get(`/owner-only/${WORKSPACE_ID}`)
      .set('Authorization', 'Bearer bad-jwt');
    expect(expired.status).toBe(HTTP_STATUS.UNAUTHORIZED);
    expect(expired.body.error.code).toBe(API_ERROR_CODES.UNAUTHORIZED);
  });

  it('enforces UUID validation, membership lookup, and role restrictions in requireRole', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: USER_ID } }, error: null });

    const invalidUuid = await request(testApp)
      .get('/owner-only/not-a-uuid')
      .set('Authorization', 'Bearer token');
    expect(invalidUuid.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(invalidUuid.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);

    mockFrom.mockReturnValueOnce(
      makeMembershipChain({ data: null, error: { message: 'db down' } }),
    );
    const dbErr = await request(testApp)
      .get(`/owner-only/${WORKSPACE_ID}`)
      .set('Authorization', 'Bearer token');
    expect(dbErr.status).toBe(HTTP_STATUS.INTERNAL_SERVER_ERROR);

    mockFrom.mockReturnValueOnce(makeMembershipChain({ data: null, error: null }));
    const nonMember = await request(testApp)
      .get(`/owner-only/${WORKSPACE_ID}`)
      .set('Authorization', 'Bearer token');
    expect(nonMember.status).toBe(HTTP_STATUS.FORBIDDEN);

    mockFrom.mockReturnValueOnce(makeMembershipChain({ data: { role: 'admin' }, error: null }));
    const adminBlocked = await request(testApp)
      .get(`/owner-only/${WORKSPACE_ID}`)
      .set('Authorization', 'Bearer token');
    expect(adminBlocked.status).toBe(HTTP_STATUS.FORBIDDEN);

    mockFrom.mockReturnValueOnce(makeMembershipChain({ data: { role: 'viewer' }, error: null }));
    const anyMemberAllowed = await request(testApp)
      .get(`/any-member/${WORKSPACE_ID}`)
      .set('Authorization', 'Bearer token');
    expect(anyMemberAllowed.status).toBe(HTTP_STATUS.OK);
    expect(anyMemberAllowed.body.role).toBe('viewer');

    mockFrom.mockReturnValueOnce(makeMembershipChain({ data: { role: 'owner' }, error: null }));
    const ownerAllowed = await request(testApp)
      .get(`/owner-only/${WORKSPACE_ID}`)
      .set('Authorization', 'Bearer token');
    expect(ownerAllowed.status).toBe(HTTP_STATUS.OK);
    expect(ownerAllowed.body).toEqual({ workspaceId: WORKSPACE_ID, role: 'owner' });
  });

  it('validates params, query, and body simultaneously and formats AppError vs masked unexpected errors', async () => {
    const badReq = await request(testApp).post('/validated/bad-uuid?page=0').send({ note: '' });
    expect(badReq.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(badReq.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);

    const goodReq = await request(testApp)
      .post(`/validated/${WORKSPACE_ID}?page=2`)
      .send({ note: 'Cash entry' });
    expect(goodReq.status).toBe(HTTP_STATUS.OK);
    expect(goodReq.body.params.id).toBe(WORKSPACE_ID);

    const appErrRes = await request(testApp).get('/throws-app-error');
    expect(appErrRes.status).toBe(HTTP_STATUS.CONFLICT);
    expect(appErrRes.body.error.message).toBe('Day is already closed');

    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const maskedErr = await request(testApp).get('/throws-unknown');
    process.env.NODE_ENV = prevNodeEnv;
    expect(maskedErr.status).toBe(HTTP_STATUS.INTERNAL_SERVER_ERROR);
    expect(maskedErr.body.error.message).toBe('Internal server error');
  });

  it('GET /api/me returns workspaces for valid user and handles DB failure cleanly', async () => {
    const app = createApp({ corsOrigins: 'http://localhost:5173', nodeEnv: 'test' });

    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: USER_ID, email: 'owner@ledgr.test' } },
      error: null,
    });
    mockFrom.mockReturnValueOnce(
      makeMembershipChain({
        data: [
          { workspace_id: WORKSPACE_ID, role: 'owner', workspaces: { name: 'Ganesh Traders' } },
          {
            workspace_id: '44444444-4444-4444-8444-444444444444',
            role: 'viewer',
            workspaces: [{ name: 'Audit Co' }],
          },
        ],
        error: null,
      }),
    );

    const okRes = await request(app).get(API_ROUTES.ME).set('Authorization', 'Bearer token');
    expect(okRes.status).toBe(HTTP_STATUS.OK);
    expect(okRes.body.user).toEqual({ id: USER_ID, email: 'owner@ledgr.test' });
    expect(okRes.body.memberships).toEqual([
      { workspaceId: WORKSPACE_ID, role: 'owner', workspaceName: 'Ganesh Traders' },
      {
        workspaceId: '44444444-4444-4444-8444-444444444444',
        role: 'viewer',
        workspaceName: 'Audit Co',
      },
    ]);

    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: USER_ID, email: 'owner@ledgr.test' } },
      error: null,
    });
    mockFrom.mockReturnValueOnce(
      makeMembershipChain({ data: null, error: { message: 'timeout' } }),
    );

    const errRes = await request(app).get(API_ROUTES.ME).set('Authorization', 'Bearer token');
    expect(errRes.status).toBe(HTTP_STATUS.INTERNAL_SERVER_ERROR);
    expect(errRes.body.error.code).toBe(API_ERROR_CODES.INTERNAL_ERROR);
  });

  it('GET /health reports unconfigured, ok, and error database connectivity accurately', async () => {
    const app = createApp({ corsOrigins: 'http://localhost:5173', nodeEnv: 'test' });

    const unconfiguredRes = await request(app).get(API_ROUTES.HEALTH);
    expect(unconfiguredRes.status).toBe(HTTP_STATUS.OK);
    expect(unconfiguredRes.body.db).toBe('unconfigured');

    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'anon-key';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';

    mockAdminFrom.mockReturnValueOnce({
      select: vi.fn(() => Promise.resolve({ error: null })),
    });
    const okHealth = await request(app).get(API_ROUTES.HEALTH);
    expect(okHealth.body.db).toBe('ok');

    mockAdminFrom.mockReturnValueOnce({
      select: vi.fn(() => Promise.resolve({ error: { message: 'connection refused' } })),
    });
    const errHealth = await request(app).get(API_ROUTES.HEALTH);
    expect(errHealth.body.db).toBe('error');
  });
});
