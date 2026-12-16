import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/shared/ConfirmDialog';
import { AUTO_REOPEN_DAY_REASON } from '@/config/constants';
import { invalidateLedgerQueries } from '@/features/transactions/api';
import { usePermissions } from '@/features/workspace/usePermissions';
import { formatDisplayDate } from '@/lib/date';
import {
  findClosedDayTargets,
  isClosedDayError,
  reopenClosedDayAccounts,
  type ClosedDayTarget,
  type ResolvedClosedDayTarget,
} from './closed-day';

interface PendingClosedDayAction {
  targets: (ClosedDayTarget | ResolvedClosedDayTarget)[];
  retry: () => Promise<void>;
}

/**
 * Shared confirmation flow for entry dialogs when an account's day is closed.
 * Call handleMutationError(error, targets, retry) inside any mutation catch block:
 * - Unrelated errors call onError(t('transactions.saveError'))
 * - Closed-day errors for non-reopen roles call onError(t('transactions.closedDayStaffError'))
 * - Closed-day errors for owner/admin resolve only the actually closed account/date(s),
 *   open the confirmation dialog, and re-run retry() after reopening.
 */
export function useClosedDayReopenPrompt({
  workspaceId,
  onError,
}: {
  workspaceId: string | undefined;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { canReopenDay } = usePermissions();
  const [pendingAction, setPendingAction] = useState<PendingClosedDayAction | null>(null);
  const [isReopening, setIsReopening] = useState(false);

  const handleMutationError = useCallback(
    async (
      error: unknown,
      targets: ClosedDayTarget[],
      retry: () => Promise<void>,
    ): Promise<void> => {
      if (!isClosedDayError(error)) {
        onError(t('transactions.saveError'));
        return;
      }

      if (!canReopenDay || !workspaceId || targets.length === 0) {
        onError(t('transactions.closedDayStaffError'));
        return;
      }

      try {
        const closedTargets = await findClosedDayTargets({ workspaceId, targets });
        setPendingAction({
          targets: closedTargets.length > 0 ? closedTargets : targets,
          retry,
        });
      } catch {
        setPendingAction({ targets, retry });
      }
    },
    [canReopenDay, onError, t, workspaceId],
  );

  const handleConfirmReopen = useCallback(async () => {
    if (!pendingAction || !workspaceId) {
      return;
    }

    const actionToRun = pendingAction;
    setIsReopening(true);
    try {
      await reopenClosedDayAccounts({
        workspaceId,
        targets: actionToRun.targets,
        reason: AUTO_REOPEN_DAY_REASON,
      });
      await invalidateLedgerQueries(queryClient, workspaceId);
    } catch {
      setPendingAction(null);
      setIsReopening(false);
      onError(t('transactions.reopenFailedError'));
      return;
    }

    try {
      await actionToRun.retry();
    } finally {
      setPendingAction(null);
      setIsReopening(false);
    }
  }, [onError, pendingAction, queryClient, t, workspaceId]);

  const description = useMemo(() => {
    if (!pendingAction) {
      return '';
    }
    const accountNames = Array.from(
      new Set(pendingAction.targets.map((item) => item.accountName?.trim()).filter(Boolean)),
    );
    const formattedDates = Array.from(
      new Set(pendingAction.targets.map((item) => formatDisplayDate(item.closingDate))),
    );
    return t('transactions.reopenConfirmDescription', {
      account: accountNames.length > 0 ? accountNames.join(', ') : t('transactions.accountLabel'),
      date: formattedDates.join(', '),
    });
  }, [pendingAction, t]);

  const reopenPromptDialog = (
    <ConfirmDialog
      open={Boolean(pendingAction)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isReopening) {
          setPendingAction(null);
        }
      }}
      title={t('transactions.reopenConfirmTitle')}
      description={description}
      confirmLabel={t('transactions.reopenAndContinue')}
      loading={isReopening}
      onConfirm={() => void handleConfirmReopen()}
    />
  );

  return {
    isConfirmOpen: Boolean(pendingAction),
    handleMutationError,
    reopenPromptDialog,
  };
}
