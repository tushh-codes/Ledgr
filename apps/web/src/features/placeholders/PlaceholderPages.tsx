import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { WEB_ROUTES } from '@/config/constants';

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
