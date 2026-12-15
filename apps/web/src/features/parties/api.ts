import type {
  CreatePartyInput,
  PartyKind,
  RecordCreditGivenInput,
  RecordPartySettlementInput,
  Tables,
} from '@ledgr/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/config/constants';
import { invalidateLedgerQueries } from '@/features/transactions/api';
import { formatPaise } from '@/lib/money';
import { getSupabaseClient } from '@/lib/supabase';

export type PartyEntryRow = Tables<'party_entries'>;

export interface PartyBalanceItem {
  partyId: string;
  workspaceId: string;
  name: string;
  phone: string;
  kind: PartyKind;
  notes: string;
  isActive: boolean;
  creditGivenPaise: number;
  paymentReceivedPaise: number;
  outstandingPaise: number;
  lastActivityDate: string | null;
}

export function buildWhatsAppPartySummary(
  workspaceName: string,
  partyName: string,
  creditGivenPaise: number,
  paymentReceivedPaise: number,
  outstandingPaise: number,
): string {
  return [
    `*${workspaceName}* — Account Summary`,
    `Party: ${partyName}`,
    `Total Credit Given: ${formatPaise(creditGivenPaise)}`,
    `Payments Received: ${formatPaise(paymentReceivedPaise)}`,
    `*Balance Due: ${formatPaise(outstandingPaise)}*`,
  ].join('\n');
}

export function usePartyBalances(workspaceId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.PARTIES(workspaceId ?? ''),
    enabled: Boolean(workspaceId),
    queryFn: async (): Promise<PartyBalanceItem[]> => {
      if (!workspaceId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('party_balances')
        .select('*')
        .eq('workspace_id', workspaceId)
        .order('name', { ascending: true });
      if (error) throw error;
      return (data ?? []).map((row) => ({
        partyId: row.party_id ?? '',
        workspaceId: row.workspace_id ?? workspaceId,
        name: row.name ?? '',
        phone: row.phone ?? '',
        kind: (row.kind ?? 'customer') as PartyKind,
        notes: row.notes ?? '',
        isActive: row.is_active ?? true,
        creditGivenPaise: row.credit_given_paise ?? 0,
        paymentReceivedPaise: row.payment_received_paise ?? 0,
        outstandingPaise: row.outstanding_paise ?? 0,
        lastActivityDate: row.last_activity_date,
      }));
    },
  });
}

export function usePartyEntries(workspaceId: string | undefined, partyId: string | undefined) {
  return useQuery({
    queryKey: QUERY_KEYS.PARTY_ENTRIES(workspaceId ?? '', partyId ?? ''),
    enabled: Boolean(workspaceId) && Boolean(partyId),
    queryFn: async (): Promise<PartyEntryRow[]> => {
      if (!workspaceId || !partyId) return [];
      const supabase = getSupabaseClient();
      const { data, error } = await supabase
        .from('party_entries')
        .select('*')
        .eq('workspace_id', workspaceId)
        .eq('party_id', partyId)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateParty(workspaceId: string | undefined, userId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: CreatePartyInput) => {
      if (!workspaceId || !userId) throw new Error('Workspace context required');
      const supabase = getSupabaseClient();
      const { error } = await supabase.from('parties').insert({
        workspace_id: workspaceId,
        name: input.name,
        phone: input.phone,
        kind: input.kind,
        notes: input.notes,
        created_by: userId,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      if (workspaceId) {
        await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PARTIES(workspaceId) });
      }
    },
  });
}

export function useRecordCreditGiven(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: RecordCreditGivenInput) => {
      if (!workspaceId) throw new Error('Workspace context required');
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('record_credit_given', {
        p_workspace_id: workspaceId,
        p_party_id: input.partyId,
        p_entry_date: input.entryDate,
        p_amount_paise: input.amountPaise,
        p_note: input.note,
        p_account_id: input.accountId ?? undefined,
      });
      if (error) throw error;
    },
    onSuccess: async (_data, vars) => {
      if (!workspaceId) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PARTIES(workspaceId) }),
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.PARTY_ENTRIES(workspaceId, vars.partyId),
        }),
        invalidateLedgerQueries(queryClient, workspaceId),
      ]);
    },
  });
}

export function useRecordPartySettlement(workspaceId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: RecordPartySettlementInput) => {
      if (!workspaceId) throw new Error('Workspace context required');
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('record_party_settlement', {
        p_workspace_id: workspaceId,
        p_party_id: input.partyId,
        p_account_id: input.accountId,
        p_entry_date: input.entryDate,
        p_amount_paise: input.amountPaise,
        p_note: input.note,
      });
      if (error) throw error;
    },
    onSuccess: async (_data, vars) => {
      if (!workspaceId) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PARTIES(workspaceId) }),
        queryClient.invalidateQueries({
          queryKey: QUERY_KEYS.PARTY_ENTRIES(workspaceId, vars.partyId),
        }),
        invalidateLedgerQueries(queryClient, workspaceId),
      ]);
    },
  });
}

export function useVoidPartyEntry(workspaceId: string | undefined, partyId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { entryId: string; reason: string }) => {
      const supabase = getSupabaseClient();
      const { error } = await supabase.rpc('void_party_entry', {
        p_entry_id: input.entryId,
        p_reason: input.reason,
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      if (!workspaceId || !partyId) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PARTIES(workspaceId) }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PARTY_ENTRIES(workspaceId, partyId) }),
        invalidateLedgerQueries(queryClient, workspaceId),
      ]);
    },
  });
}
