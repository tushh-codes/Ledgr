import {
  ArrowLeftRight,
  BookOpenCheck,
  LayoutDashboard,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { WEB_ROUTES } from '@/config/constants';

interface PlaceholderPageProps {
  titleKey: string;
  subtitleKey: string;
  emptyTitleKey: string;
  emptyDescriptionKey: string;
  phase: number;
  icon: LucideIcon;
}

function FeaturePlaceholderPage({
  titleKey,
  subtitleKey,
  emptyTitleKey,
  emptyDescriptionKey,
  phase,
  icon,
}: PlaceholderPageProps) {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t(titleKey)}
        subtitle={t(subtitleKey)}
        actions={<Badge variant="accent">{t('common.comingSoonBadge', { phase })}</Badge>}
      />
      <EmptyState icon={icon} title={t(emptyTitleKey)} description={t(emptyDescriptionKey)} />
    </div>
  );
}

export function OverviewPage() {
  return (
    <FeaturePlaceholderPage
      titleKey="pages.overview.title"
      subtitleKey="pages.overview.subtitle"
      emptyTitleKey="pages.overview.emptyTitle"
      emptyDescriptionKey="pages.overview.emptyDescription"
      phase={6}
      icon={LayoutDashboard}
    />
  );
}

export function TransactionsPage() {
  return (
    <FeaturePlaceholderPage
      titleKey="pages.transactions.title"
      subtitleKey="pages.transactions.subtitle"
      emptyTitleKey="pages.transactions.emptyTitle"
      emptyDescriptionKey="pages.transactions.emptyDescription"
      phase={4}
      icon={ArrowLeftRight}
    />
  );
}

export function DailyBookPage() {
  return (
    <FeaturePlaceholderPage
      titleKey="pages.dailyBook.title"
      subtitleKey="pages.dailyBook.subtitle"
      emptyTitleKey="pages.dailyBook.emptyTitle"
      emptyDescriptionKey="pages.dailyBook.emptyDescription"
      phase={5}
      icon={BookOpenCheck}
    />
  );
}

export function AccountsPage() {
  return (
    <FeaturePlaceholderPage
      titleKey="pages.accounts.title"
      subtitleKey="pages.accounts.subtitle"
      emptyTitleKey="pages.accounts.emptyTitle"
      emptyDescriptionKey="pages.accounts.emptyDescription"
      phase={4}
      icon={Wallet}
    />
  );
}

export function PartiesPage() {
  return (
    <FeaturePlaceholderPage
      titleKey="pages.parties.title"
      subtitleKey="pages.parties.subtitle"
      emptyTitleKey="pages.parties.emptyTitle"
      emptyDescriptionKey="pages.parties.emptyDescription"
      phase={8}
      icon={Users}
    />
  );
}

export function SettingsPage() {
  return (
    <FeaturePlaceholderPage
      titleKey="pages.settings.title"
      subtitleKey="pages.settings.subtitle"
      emptyTitleKey="pages.settings.emptyTitle"
      emptyDescriptionKey="pages.settings.emptyDescription"
      phase={3}
      icon={Settings}
    />
  );
}

export function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <CardTitle>{t('common.notFound.title')}</CardTitle>
          <p className="text-sm text-[var(--text-muted)]">{t('common.notFound.description')}</p>
        </CardHeader>
        <CardContent>
          <Link to={WEB_ROUTES.APP}>
            <Button>{t('common.notFound.backHome')}</Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
