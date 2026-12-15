import { describe, expect, it } from 'vitest';
import { paiseToRupeesChartValue, transformExpenseCategoryRows, transformSeriesRows } from './api';

describe('dashboard transformation helpers', () => {
  it('converts paise to chart rupee values cleanly', () => {
    expect(paiseToRupeesChartValue(123_450)).toBe(1234.5);
    expect(paiseToRupeesChartValue(-5000)).toBe(-50);
  });

  it('transforms daily series rows with display labels', () => {
    const out = transformSeriesRows([
      {
        series_date: '2026-12-15',
        in_paise: 100_000,
        out_paise: 25_000,
        closing_balance_paise: 75_000,
      },
    ]);

    expect(out[0]).toMatchObject({
      date: '2026-12-15',
      label: '15 Dec',
      inRupees: 1000,
      outRupees: 250,
      closingRupees: 750,
    });
  });

  it('computes category expense percentage shares summing near 100%', () => {
    const rows = transformExpenseCategoryRows([
      { category_id: '1', category_name: 'Rent', total_paise: 75_000, txn_count: 1 },
      { category_id: '2', category_name: 'Food', total_paise: 25_000, txn_count: 3 },
    ]);

    expect(rows[0]?.sharePercent).toBe(75);
    expect(rows[1]?.sharePercent).toBe(25);
  });
});
