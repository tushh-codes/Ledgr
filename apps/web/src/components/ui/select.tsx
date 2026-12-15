import { ChevronDown } from 'lucide-react';
import type { SelectHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  containerClassName?: string;
}

export function Select({ className, containerClassName, children, ...props }: SelectProps) {
  return (
    <div className={cn('relative w-full', containerClassName)}>
      <select
        className={cn(
          'flex h-10 w-full cursor-pointer appearance-none rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-3 pr-9 text-sm text-[var(--text)] transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
        aria-hidden="true"
      />
    </div>
  );
}
