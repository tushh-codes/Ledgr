import { Navigate, Route, Routes } from 'react-router-dom';
import { WEB_ROUTES } from '@/config/constants';
import {
  AccountsPage,
  AuthPlaceholderPage,
  DailyBookPage,
  NotFoundPage,
  OverviewPage,
  PartiesPage,
  SettingsPage,
  TransactionsPage,
} from '@/features/placeholders/PlaceholderPages';
import { AppLayout } from './layout';

export function AppRouter() {
  return (
    <Routes>
      <Route path={WEB_ROUTES.ROOT} element={<Navigate to={WEB_ROUTES.APP} replace />} />
      <Route path={WEB_ROUTES.LOGIN} element={<AuthPlaceholderPage mode="login" />} />
      <Route path={WEB_ROUTES.SIGNUP} element={<AuthPlaceholderPage mode="signup" />} />
      <Route path={WEB_ROUTES.FORGOT_PASSWORD} element={<AuthPlaceholderPage mode="forgot" />} />

      <Route path={WEB_ROUTES.APP} element={<AppLayout />}>
        <Route index element={<OverviewPage />} />
        <Route path="transactions" element={<TransactionsPage />} />
        <Route path="daily-book" element={<DailyBookPage />} />
        <Route path="accounts" element={<AccountsPage />} />
        <Route path="parties" element={<PartiesPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
