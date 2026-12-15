import type { Database, WorkspaceRole } from '@ledgr/shared';
import type { SupabaseClient, User } from '@supabase/supabase-js';

declare global {
  namespace Express {
    interface Request {
      user?: User;
      accessToken?: string;
      supabase?: SupabaseClient<Database>;
      workspaceId?: string;
      workspaceRole?: WorkspaceRole;
    }
  }
}

export {};
