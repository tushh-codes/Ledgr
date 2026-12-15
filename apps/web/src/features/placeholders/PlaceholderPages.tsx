import { Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { WEB_ROUTES } from '@/config/constants';

export function PartiesPage() {
  const { t } = useTranslation();

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.parties.title')}
        subtitle={t('pages.parties.subtitle')}
        actions={<Badge variant="accent">{t('common.comingSoonBadge', { phase: 8 })}</Badge>}
      />
      <EmptyState
        icon={Users}
        title={t('pages.parties.emptyTitle')}
        description={t('pages.parties.emptyDescription')}
      />
    </div>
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
