import { Calendar } from 'lucide-react';
import { useRef, type InputHTMLAttributes, type MouseEvent } from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  containerClassName?: string;
}

type DatePickerInputElement = HTMLInputElement & { showPicker?: () => void };

export function Input({
  className,
  containerClassName,
  type = 'text',
  onClick,
  ...props
}: InputProps) {
  const dateInputRef = useRef<DatePickerInputElement | null>(null);

  if (type === 'date') {
    function openNativeDatePicker() {
      try {
        dateInputRef.current?.showPicker?.();
      } catch {
        // Fallback for browsers or test runtimes without showPicker()
      }
    }

    function handleClick(event: MouseEvent<HTMLInputElement>) {
      event.stopPropagation();
      openNativeDatePicker();
      onClick?.(event);
    }

    return (
      <div
        className={cn('relative flex w-full items-center', containerClassName)}
        onClick={() => openNativeDatePicker()}
      >
        <input
          ref={dateInputRef}
          type="date"
          onClick={handleClick}
          className={cn(
            'flex h-10 w-full cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-3 pr-9 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0',
            className,
          )}
          {...props}
        />
        <Calendar
          className="pointer-events-none absolute right-3 h-4 w-4 text-[var(--text-muted)]"
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <input
      type={type}
      className={cn(
        'flex h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}
