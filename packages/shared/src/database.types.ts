export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      accounts: {
        Row: {
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["account_kind"]
          name: string
          opening_balance_paise: number
          sort_order: number
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          is_active?: boolean
          kind: Database["public"]["Enums"]["account_kind"]
          name: string
          opening_balance_paise?: number
          sort_order?: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["account_kind"]
          name?: string
          opening_balance_paise?: number
          sort_order?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          workspace_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["category_kind"]
          name: string
          sort_order: number
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          is_active?: boolean
          kind: Database["public"]["Enums"]["category_kind"]
          name: string
          sort_order?: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["category_kind"]
          name?: string
          sort_order?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_closings: {
        Row: {
          account_id: string
          closed_at: string
          closed_by: string
          closing_date: string
          counted_paise: number
          created_at: string
          difference_paise: number | null
          expected_paise: number
          id: string
          is_closed: boolean
          note: string
          reopen_reason: string | null
          reopened_at: string | null
          reopened_by: string | null
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          closed_at?: string
          closed_by: string
          closing_date: string
          counted_paise: number
          created_at?: string
          difference_paise?: never
          expected_paise: number
          id?: string
          is_closed?: boolean
          note?: string
          reopen_reason?: string | null
          reopened_at?: string | null
          reopened_by?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          account_id?: string
          closed_at?: string
          closed_by?: string
          closing_date?: string
          counted_paise?: number
          created_at?: string
          difference_paise?: never
          expected_paise?: number
          id?: string
          is_closed?: boolean
          note?: string
          reopen_reason?: string | null
          reopened_at?: string | null
          reopened_by?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_closings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "daily_closings_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_closings_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      import_batches: {
        Row: {
          created_at: string
          created_by: string
          filename: string
          id: string
          row_count: number
          status: Database["public"]["Enums"]["txn_status"]
          voided_at: string | null
          voided_by: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          filename: string
          id?: string
          row_count: number
          status?: Database["public"]["Enums"]["txn_status"]
          voided_at?: string | null
          voided_by?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          filename?: string
          id?: string
          row_count?: number
          status?: Database["public"]["Enums"]["txn_status"]
          voided_at?: string | null
          voided_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_batches_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      parties: {
        Row: {
          created_at: string
          created_by: string
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["party_kind"]
          name: string
          notes: string
          phone: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["party_kind"]
          name: string
          notes?: string
          phone?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["party_kind"]
          name?: string
          notes?: string
          phone?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parties_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      party_entries: {
        Row: {
          amount_paise: number
          created_at: string
          created_by: string
          entry_date: string
          id: string
          kind: Database["public"]["Enums"]["party_entry_kind"]
          linked_transaction_id: string | null
          note: string
          party_id: string
          status: Database["public"]["Enums"]["txn_status"]
          updated_at: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount_paise: number
          created_at?: string
          created_by: string
          entry_date: string
          id?: string
          kind: Database["public"]["Enums"]["party_entry_kind"]
          linked_transaction_id?: string | null
          note?: string
          party_id: string
          status?: Database["public"]["Enums"]["txn_status"]
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          workspace_id: string
        }
        Update: {
          amount_paise?: number
          created_at?: string
          created_by?: string
          entry_date?: string
          id?: string
          kind?: Database["public"]["Enums"]["party_entry_kind"]
          linked_transaction_id?: string | null
          note?: string
          party_id?: string
          status?: Database["public"]["Enums"]["txn_status"]
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "party_entries_linked_transaction_id_fkey"
            columns: ["linked_transaction_id"]
            isOneToOne: false
            referencedRelation: "transactions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_entries_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "party_entries_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "party_entries_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          full_name: string
          id: string
          preferred_language: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name?: string
          id: string
          preferred_language?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          preferred_language?: string
          updated_at?: string
        }
        Relationships: []
      }
      transactions: {
        Row: {
          account_id: string
          amount_paise: number
          category_id: string | null
          created_at: string
          created_by: string
          direction: Database["public"]["Enums"]["txn_direction"]
          id: string
          import_batch_id: string | null
          note: string
          party_id: string | null
          status: Database["public"]["Enums"]["txn_status"]
          transfer_group_id: string | null
          txn_date: string
          updated_at: string
          void_reason: string | null
          voided_at: string | null
          voided_by: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          account_id: string
          amount_paise: number
          category_id?: string | null
          created_at?: string
          created_by: string
          direction: Database["public"]["Enums"]["txn_direction"]
          id?: string
          import_batch_id?: string | null
          note?: string
          party_id?: string | null
          status?: Database["public"]["Enums"]["txn_status"]
          transfer_group_id?: string | null
          txn_date: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          workspace_id: string
        }
        Update: {
          account_id?: string
          amount_paise?: number
          category_id?: string | null
          created_at?: string
          created_by?: string
          direction?: Database["public"]["Enums"]["txn_direction"]
          id?: string
          import_batch_id?: string | null
          note?: string
          party_id?: string | null
          status?: Database["public"]["Enums"]["txn_status"]
          transfer_group_id?: string | null
          txn_date?: string
          updated_at?: string
          void_reason?: string | null
          voided_at?: string | null
          voided_by?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "account_balances"
            referencedColumns: ["account_id"]
          },
          {
            foreignKeyName: "transactions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "accounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "monthly_category_totals"
            referencedColumns: ["category_id"]
          },
          {
            foreignKeyName: "transactions_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "party_balances"
            referencedColumns: ["party_id"]
          },
          {
            foreignKeyName: "transactions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          revoked_at: string | null
          role: Database["public"]["Enums"]["member_role"]
          token_hash: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at: string
          id?: string
          invited_by: string
          revoked_at?: string | null
          role: Database["public"]["Enums"]["member_role"]
          token_hash: string
          workspace_id: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["member_role"]
          token_hash?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_invites_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          role: Database["public"]["Enums"]["member_role"]
          updated_at: string
          user_id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role: Database["public"]["Enums"]["member_role"]
          updated_at?: string
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          role?: Database["public"]["Enums"]["member_role"]
          updated_at?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          created_by: string
          currency: string
          fy_start_month: number
          id: string
          name: string
          staff_backdate_days: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          currency?: string
          fy_start_month?: number
          id?: string
          name: string
          staff_backdate_days?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          currency?: string
          fy_start_month?: number
          id?: string
          name?: string
          staff_backdate_days?: number
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      account_balances: {
        Row: {
          account_id: string | null
          current_balance_paise: number | null
          is_active: boolean | null
          kind: Database["public"]["Enums"]["account_kind"] | null
          name: string | null
          opening_balance_paise: number | null
          sort_order: number | null
          total_in_paise: number | null
          total_out_paise: number | null
          txn_count: number | null
          workspace_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_summary: {
        Row: {
          account_id: string | null
          closing_id: string | null
          counted_paise: number | null
          difference_paise: number | null
          expected_closing_paise: number | null
          in_paise: number | null
          is_closed: boolean | null
          opening_paise: number | null
          out_paise: number | null
          summary_date: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      monthly_category_totals: {
        Row: {
          category_id: string | null
          category_kind: Database["public"]["Enums"]["category_kind"] | null
          category_name: string | null
          direction: Database["public"]["Enums"]["txn_direction"] | null
          month_start: string | null
          total_paise: number | null
          txn_count: number | null
          workspace_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "transactions_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      party_balances: {
        Row: {
          credit_given_paise: number | null
          is_active: boolean | null
          kind: Database["public"]["Enums"]["party_kind"] | null
          last_activity_date: string | null
          name: string | null
          notes: string | null
          outstanding_paise: number | null
          party_id: string | null
          payment_received_paise: number | null
          phone: string | null
          workspace_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "parties_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_workspace_invite: {
        Args: { p_token_hash: string }
        Returns: string
      }
      bulk_void_transactions: {
        Args: {
          p_reason: string
          p_transaction_ids: string[]
          p_workspace_id: string
        }
        Returns: number
      }
      change_member_role: {
        Args: {
          p_new_role: Database["public"]["Enums"]["member_role"]
          p_user_id: string
          p_workspace_id: string
        }
        Returns: undefined
      }
      close_day: {
        Args: {
          p_account_id: string
          p_closing_date: string
          p_counted_paise: number
          p_note?: string
          p_workspace_id: string
        }
        Returns: string
      }
      commit_excel_import: {
        Args: { p_filename: string; p_rows: Json; p_workspace_id: string }
        Returns: string
      }
      create_transfer: {
        Args: {
          p_amount_paise: number
          p_from_account_id: string
          p_note?: string
          p_to_account_id: string
          p_txn_date: string
          p_workspace_id: string
        }
        Returns: string
      }
      create_workspace: {
        Args: {
          p_accounts?: Json
          p_name: string
          p_opening_cash_paise?: number
        }
        Returns: string
      }
      get_dashboard_series: {
        Args: { p_from: string; p_to: string; p_workspace_id: string }
        Returns: {
          closing_balance_paise: number
          in_paise: number
          out_paise: number
          series_date: string
        }[]
      }
      get_dashboard_summary: {
        Args: { p_from: string; p_to: string; p_workspace_id: string }
        Returns: {
          month_net_paise: number
          period_in_paise: number
          period_net_paise: number
          period_out_paise: number
          today_in_paise: number
          today_out_paise: number
          total_balance_paise: number
        }[]
      }
      get_days_needing_attention: {
        Args: { p_limit?: number; p_workspace_id: string }
        Returns: {
          account_id: string
          account_kind: Database["public"]["Enums"]["account_kind"]
          account_name: string
          counted_paise: number
          difference_paise: number
          expected_closing_paise: number
          is_closed: boolean
          issue_type: string
          summary_date: string
        }[]
      }
      get_expense_by_category: {
        Args: { p_from: string; p_to: string; p_workspace_id: string }
        Returns: {
          category_id: string
          category_name: string
          total_paise: number
          txn_count: number
        }[]
      }
      get_income_by_account_kind: {
        Args: { p_from: string; p_to: string; p_workspace_id: string }
        Returns: {
          kind: Database["public"]["Enums"]["account_kind"]
          total_paise: number
          txn_count: number
        }[]
      }
      has_role: {
        Args: {
          allowed_roles: Database["public"]["Enums"]["member_role"][]
          ws_id: string
        }
        Returns: boolean
      }
      is_workspace_member: { Args: { ws_id: string }; Returns: boolean }
      ist_today: { Args: Record<PropertyKey, never>; Returns: string }
      list_workspace_members: {
        Args: { p_workspace_id: string }
        Returns: {
          created_at: string
          email: string
          full_name: string
          role: Database["public"]["Enums"]["member_role"]
          user_id: string
        }[]
      }
      record_credit_given: {
        Args: {
          p_account_id?: string
          p_amount_paise: number
          p_entry_date: string
          p_note?: string
          p_party_id: string
          p_workspace_id: string
        }
        Returns: string
      }
      record_party_settlement: {
        Args: {
          p_account_id: string
          p_amount_paise: number
          p_entry_date: string
          p_note?: string
          p_party_id: string
          p_workspace_id: string
        }
        Returns: string
      }
      remove_workspace_member: {
        Args: { p_user_id: string; p_workspace_id: string }
        Returns: undefined
      }
      reopen_day: {
        Args: { p_closing_id: string; p_reason: string }
        Returns: undefined
      }
      reorder_accounts: {
        Args: { p_account_ids: string[]; p_workspace_id: string }
        Returns: undefined
      }
      reset_workspace_data: {
        Args: {
          p_confirmation_name: string
          p_reset_opening_balances?: boolean
          p_workspace_id: string
        }
        Returns: Json
      }
      undo_import_batch: {
        Args: { p_batch_id: string; p_reason?: string }
        Returns: undefined
      }
      void_party_entry: {
        Args: { p_entry_id: string; p_reason: string }
        Returns: undefined
      }
      void_transaction: {
        Args: { p_reason: string; p_transaction_id: string }
        Returns: undefined
      }
      void_transactions_by_date: {
        Args: {
          p_account_id?: string
          p_reason: string
          p_txn_date: string
          p_workspace_id: string
        }
        Returns: number
      }
      workspace_role: {
        Args: { ws_id: string }
        Returns: Database["public"]["Enums"]["member_role"]
      }
    }
    Enums: {
      account_kind: "cash" | "upi" | "bank" | "other"
      category_kind: "income" | "expense"
      member_role: "owner" | "admin" | "staff" | "viewer"
      party_entry_kind: "credit_given" | "payment_received" | "opening_balance"
      party_kind: "customer" | "supplier" | "other"
      txn_direction: "in" | "out"
      txn_status: "active" | "void"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      account_kind: ["cash", "upi", "bank", "other"],
      category_kind: ["income", "expense"],
      member_role: ["owner", "admin", "staff", "viewer"],
      party_entry_kind: ["credit_given", "payment_received", "opening_balance"],
      party_kind: ["customer", "supplier", "other"],
      txn_direction: ["in", "out"],
      txn_status: ["active", "void"],
    },
  },
} as const
