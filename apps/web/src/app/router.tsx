import { Navigate, Route, Routes } from 'react-router-dom';
import { WEB_ROUTES } from '@/config/constants';
import { AccountsPage } from '@/features/accounts/AccountsPage';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { ProtectedRoute, PublicOnlyRoute } from '@/features/auth/RouteGuards';
import { SignupPage } from '@/features/auth/SignupPage';
import { AuditLogPage } from '@/features/audit/AuditLogPage';
import { OverviewPage } from '@/features/dashboard/OverviewPage';
import { DailyBookPage } from '@/features/day-close/DailyBookPage';
import { ImportPage } from '@/features/imports/ImportPage';
import { AcceptInvitePage } from '@/features/members/AcceptInvitePage';
import { MembersPage } from '@/features/members/MembersPage';
import { PartiesPage } from '@/features/parties/PartiesPage';
import { PartyDetailPage } from '@/features/parties/PartyDetailPage';
import { NotFoundPage } from '@/features/placeholders/PlaceholderPages';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { TransactionsPage } from '@/features/transactions/TransactionsPage';
import { WorkspaceProvider } from '@/features/workspace/WorkspaceProvider';
import { AppLayout } from './layout';

export function AppRouter() {
  return (
    <Routes>
      <Route path={WEB_ROUTES.ROOT} element={<Navigate to={WEB_ROUTES.APP} replace />} />

      <Route element={<PublicOnlyRoute />}>
        <Route path={WEB_ROUTES.LOGIN} element={<LoginPage />} />
        <Route path={WEB_ROUTES.SIGNUP} element={<SignupPage />} />
        <Route path={WEB_ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
      </Route>

      <Route path={WEB_ROUTES.RESET_PASSWORD} element={<ResetPasswordPage />} />
      <Route path={WEB_ROUTES.ACCEPT_INVITE} element={<AcceptInvitePage />} />

      <Route element={<ProtectedRoute />}>
        <Route
          path={WEB_ROUTES.APP}
          element={
            <WorkspaceProvider>
              <AppLayout />
            </WorkspaceProvider>
          }
        >
          <Route index element={<OverviewPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="daily-book" element={<DailyBookPage />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="parties" element={<PartiesPage />} />
          <Route path="parties/:partyId" element={<PartyDetailPage />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="members" element={<MembersPage />} />
          <Route path="audit" element={<AuditLogPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
