import type { Capability } from '@ledgr/shared';
import {
  ArrowLeftRight,
  BookOpenCheck,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Settings,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { WEB_ROUTES } from '@/config/constants';

export interface NavItemConfig {
  to: string;
  labelKey: string;
  icon: LucideIcon;
  mobilePrimary?: boolean;
  end?: boolean;
  requiredCapability?: Capability;
}

export const PRIMARY_NAV_ITEMS: readonly NavItemConfig[] = [
  {
    to: WEB_ROUTES.APP,
    labelKey: 'nav.overview',
    icon: LayoutDashboard,
    mobilePrimary: true,
    end: true,
  },
  {
    to: WEB_ROUTES.TRANSACTIONS,
    labelKey: 'nav.transactions',
    icon: ArrowLeftRight,
    mobilePrimary: true,
  },
  {
    to: WEB_ROUTES.DAILY_BOOK,
    labelKey: 'nav.dailyBook',
    icon: BookOpenCheck,
    mobilePrimary: true,
  },
  {
    to: WEB_ROUTES.ACCOUNTS,
    labelKey: 'nav.accounts',
    icon: Wallet,
    mobilePrimary: true,
  },
  {
    to: WEB_ROUTES.PARTIES,
    labelKey: 'nav.parties',
    icon: Users,
    mobilePrimary: false,
  },
  {
    to: WEB_ROUTES.IMPORT,
    labelKey: 'nav.import',
    icon: FileSpreadsheet,
    mobilePrimary: false,
    requiredCapability: 'manage_accounts',
  },
  {
    to: WEB_ROUTES.MEMBERS,
    labelKey: 'nav.members',
    icon: UserPlus,
    mobilePrimary: false,
    requiredCapability: 'manage_members',
  },
  {
    to: WEB_ROUTES.AUDIT,
    labelKey: 'nav.audit',
    icon: History,
    mobilePrimary: false,
    requiredCapability: 'view_audit_log',
  },
  {
    to: WEB_ROUTES.SETTINGS,
    labelKey: 'nav.settings',
    icon: Settings,
    mobilePrimary: true,
  },
] as const;
