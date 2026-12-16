import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { AmountInput } from './AmountInput';

afterEach(() => {
  cleanup();
});

function ControlledAmountHarness({ initialPaise = null }: { initialPaise?: number | null }) {
  const [val, setVal] = useState<number | null>(initialPaise);
  return (
    <div>
      <AmountInput
        label="Amount (INR)"
        hint="Supports + and −"
        valuePaise={val}
        onPaiseChange={setVal}
      />
      <output data-testid="paise-output">{String(val)}</output>
    </div>
  );
}

describe('Shared Financial UI primitives', () => {
  it('formats typed digits with Indian commas and keeps 0 distinct from empty', () => {
    render(<ControlledAmountHarness initialPaise={0} />);
    const input = screen.getByLabelText('Amount (INR)') as HTMLInputElement;
    expect(input.value).toBe('0');

    fireEvent.change(input, { target: { value: '123456.75' } });
    expect(input.value).toBe('1,23,456.75');
    expect(screen.getByTestId('paise-output')).toHaveTextContent('12345675');

    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');
    expect(screen.getByTestId('paise-output')).toHaveTextContent('null');
  });

  it('evaluates inline math expressions live and normalizes formatted rupees on blur', () => {
    render(<ControlledAmountHarness />);
    const input = screen.getByLabelText('Amount (INR)') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '500+250-50' } });
    expect(screen.getByTestId('paise-output')).toHaveTextContent('70000');
    expect(screen.getByText('= ₹700.00')).toBeInTheDocument();

    fireEvent.blur(input);
    expect(input.value).toBe('700');
  });

  it('renders accessible error state on AmountInput', () => {
    render(
      <AmountInput
        label="Counted"
        valuePaise={null}
        onPaiseChange={vi.fn()}
        error="Enter a valid amount"
      />,
    );
    const input = screen.getByLabelText('Counted');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Enter a valid amount')).toBeInTheDocument();
  });

  it('opens date picker via showPicker() when clicking anywhere on Input type="date"', () => {
    render(<Input type="date" aria-label="Entry date" value="2026-12-16" onChange={vi.fn()} />);
    const dateInput = screen.getByLabelText('Entry date') as HTMLInputElement & {
      showPicker?: () => void;
    };
    const showPickerSpy = vi.fn();
    dateInput.showPicker = showPickerSpy;

    fireEvent.click(dateInput);
    expect(showPickerSpy).toHaveBeenCalledTimes(1);
  });

  it('renders Select with options and emits changes cleanly', () => {
    const onChange = vi.fn();
    render(
      <Select aria-label="Account" value="cash" onChange={onChange}>
        <option value="cash">Cash</option>
        <option value="upi">UPI</option>
      </Select>,
    );

    const select = screen.getByLabelText('Account') as HTMLSelectElement;
    expect(select.value).toBe('cash');
    fireEvent.change(select, { target: { value: 'upi' } });
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
