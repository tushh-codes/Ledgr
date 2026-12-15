import { useId, type InputHTMLAttributes } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export function TextField({ label, error, className, ...props }: TextFieldProps) {
  const inputId = useId();
  const errorId = useId();

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-[var(--text)]">
        {label}
      </label>
      <Input
        id={inputId}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        className={cn(error ? 'border-[var(--out)]' : undefined, className)}
        {...props}
      />
      {error ? (
        <p id={errorId} className="text-xs font-medium text-[var(--out)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
