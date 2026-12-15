import { API_ERROR_CODES, API_ROUTES, HTTP_STATUS, PaiseAmountSchema } from '@ledgr/shared';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../src/app.js';
import { errorHandler } from '../src/middleware/error.js';
import { validate } from '../src/middleware/validate.js';

describe('Ledgr API foundation', () => {
  const app = createApp({
    corsOrigins: 'http://localhost:5173',
    nodeEnv: 'test',
  });

  it('GET /health returns 200 and service status', async () => {
    const res = await request(app).get(API_ROUTES.HEALTH);

    expect(res.status).toBe(HTTP_STATUS.OK);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('ledgr-api');
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('GET /api/me without authorization token returns 401 in standard format', async () => {
    const res = await request(app).get(API_ROUTES.ME);

    expect(res.status).toBe(HTTP_STATUS.UNAUTHORIZED);
    expect(res.body).toEqual({
      error: {
        code: API_ERROR_CODES.UNAUTHORIZED,
        message: 'Missing or invalid authorization header',
      },
    });
  });

  it('returns 404 in standard format for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(HTTP_STATUS.NOT_FOUND);
    expect(res.body).toEqual({
      error: {
        code: API_ERROR_CODES.NOT_FOUND,
        message: 'Route not found',
      },
    });
  });

  it('validate middleware maps invalid body to 400 VALIDATION_ERROR', async () => {
    const testApp = createApp({ corsOrigins: 'http://localhost:5173', nodeEnv: 'test' });
    const SampleSchema = z.object({ amountPaise: PaiseAmountSchema });

    // Mount a temporary validation route before error handling on a minimal express instance
    const express = (await import('express')).default;
    const isolated = express();
    isolated.use(express.json());
    isolated.post('/test-validate', validate({ body: SampleSchema }), (_req, res) => {
      res.status(HTTP_STATUS.OK).json({ ok: true });
    });
    isolated.use(errorHandler);

    const res = await request(isolated).post('/test-validate').send({ amountPaise: -50 });

    expect(testApp).toBeDefined();
    expect(res.status).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(res.body.error.code).toBe(API_ERROR_CODES.VALIDATION_ERROR);
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details[0]?.path).toBe('amountPaise');
  });
});
