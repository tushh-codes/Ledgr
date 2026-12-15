import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        neutral: 'bg-[var(--surface-muted)] text-[var(--text-muted)]',
        in: 'bg-[var(--in-bg)] text-[var(--in)]',
        out: 'bg-[var(--out-bg)] text-[var(--out)]',
        warning: 'bg-[var(--warning-bg)] text-[var(--warning)]',
        accent: 'bg-[var(--accent)]/12 text-[var(--accent)]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
