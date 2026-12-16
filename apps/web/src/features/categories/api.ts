import type { CategoryKind, CreateCategoryInput, Tables, UpdateCategoryInput } from '@ledgr/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/config/constants';
import { invalidateLedgerQueries } from '@/features/transactions/api';
import { getSupabaseClient } from '@/lib/supabase';

export type CategoryItem = Tables<'categories'>;

export function useCategories(workspaceId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.CATEGORIES(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async (): Promise<CategoryItem[]> => {
      if (!workspaceId) {
        return [];
      }
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('workspace_id', workspaceId)
        .order('kind', { ascending: true })
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true });

      if (error) {
        throw error;
      }

      return data ?? [];
    },
  });
}

export function useCreateCategory(workspaceId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreateCategoryInput & { sortOrder: number }) => {
      if (!workspaceId || !userId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const { error } = await supabase.from('categories').insert({
        workspace_id: workspaceId,
        name: input.name,
        kind: input.kind,
        sort_order: input.sortOrder,
        created_by: userId,
      });

      if (error) {
        throw error;
      }
    },
    onSuccess: async () => {
      if (!workspaceId) {
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.CATEGORIES(workspaceId) }),
        invalidateLedgerQueries(queryClient, workspaceId),
      ]);
    },
  });
}

export function useUpdateCategory(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpdateCategoryInput & { categoryId: string }) => {
      if (!workspaceId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('categories')
        .update({ name: input.name })
        .eq('id', input.categoryId)
        .eq('workspace_id', workspaceId);

      if (error) {
        throw error;
      }
    },
    onSuccess: async () => {
      if (!workspaceId) {
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.CATEGORIES(workspaceId) }),
        invalidateLedgerQueries(queryClient, workspaceId),
      ]);
    },
  });
}

export function useToggleCategoryArchive(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { categoryId: string; isActive: boolean }) => {
      if (!workspaceId) {
        throw new Error('Workspace context required');
      }
      const supabase = getSupabaseClient();
      const { error } = await supabase
        .from('categories')
        .update({ is_active: input.isActive })
        .eq('id', input.categoryId)
        .eq('workspace_id', workspaceId);

      if (error) {
        throw error;
      }
    },
    onSuccess: async () => {
      if (!workspaceId) {
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.CATEGORIES(workspaceId) }),
        invalidateLedgerQueries(queryClient, workspaceId),
      ]);
    },
  });
}

export function filterCategoriesByKind(
  categories: readonly CategoryItem[],
  kind: CategoryKind,
  includeArchived: boolean,
): CategoryItem[] {
  return categories.filter((c) => c.kind === kind && (includeArchived || c.is_active));
}
