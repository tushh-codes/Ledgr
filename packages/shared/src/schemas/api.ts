import { z } from 'zod';
import { API_ERROR_CODES } from '../constants/http.js';
import { UuidSchema, WorkspaceRoleSchema } from './common.js';

export const ApiErrorDetailSchema = z.object({
  path: z.string(),
  message: z.string(),
});

export const ApiErrorCodeSchema = z.enum([
  API_ERROR_CODES.VALIDATION_ERROR,
  API_ERROR_CODES.UNAUTHORIZED,
  API_ERROR_CODES.FORBIDDEN,
  API_ERROR_CODES.NOT_FOUND,
  API_ERROR_CODES.CONFLICT,
  API_ERROR_CODES.RATE_LIMITED,
  API_ERROR_CODES.INTERNAL_ERROR,
]);

export const ApiErrorResponseSchema = z.object({
  error: z.object({
    code: ApiErrorCodeSchema,
    message: z.string(),
    details: z.array(ApiErrorDetailSchema).optional(),
  }),
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

export const HealthResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.literal('ledgr-api'),
  timestamp: z.string(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

export const WorkspaceMembershipSummarySchema = z.object({
  workspaceId: UuidSchema,
  role: WorkspaceRoleSchema,
  workspaceName: z.string().optional(),
});
export type WorkspaceMembershipSummary = z.infer<typeof WorkspaceMembershipSummarySchema>;

export const MeResponseSchema = z.object({
  user: z.object({
    id: UuidSchema,
    email: z.string().email().nullable(),
  }),
  memberships: z.array(WorkspaceMembershipSummarySchema),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;
