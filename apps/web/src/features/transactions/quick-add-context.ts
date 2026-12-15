import { createContext, useContext } from 'react';

export interface QuickAddContextValue {
  openQuickAdd: () => void;
}

export const QuickAddContext = createContext<QuickAddContextValue | null>(null);

export function useQuickAdd(): QuickAddContextValue {
  const ctx = useContext(QuickAddContext);
  if (!ctx) {
    throw new Error('useQuickAdd must be used inside AppLayout');
  }
  return ctx;
}
