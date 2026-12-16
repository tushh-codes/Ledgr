import { describe, expect, it } from 'vitest';
import { paiseToRupeesChartValue, transformExpenseCategoryRows, transformSeriesRows } from './api';

describe('dashboard transformation helpers', () => {
  it('converts positive, zero, and negative paise to exact chart rupee numbers', () => {
    expect(paiseToRupeesChartValue(0)).toBe(0);
    expect(paiseToRupeesChartValue(123_450)).toBe(1234.5);
    expect(paiseToRupeesChartValue(-25_000)).toBe(-250);
  });

  it('transforms daily series rows including empty lists and negative closing balances', () => {
    expect(transformSeriesRows([])).toEqual([]);

    const out = transformSeriesRows([
      {
        series_date: '2026-12-15',
        in_paise: 100_000,
        out_paise: 25_000,
        closing_balance_paise: 75_000,
      },
      {
        series_date: '2026-12-16',
        in_paise: 0,
        out_paise: 100_000,
        closing_balance_paise: -25_000,
      },
    ]);

    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({
      date: '2026-12-15',
      label: '15 Dec',
      inRupees: 1000,
      outRupees: 250,
      closingRupees: 750,
    });
    expect(out[1]).toMatchObject({
      date: '2026-12-16',
      inRupees: 0,
      outRupees: 1000,
      closingRupees: -250,
    });
  });

  it('computes category expense percentage shares and avoids division by zero on zero totals', () => {
    const rows = transformExpenseCategoryRows([
      { category_id: '1', category_name: 'Rent', total_paise: 75_000, txn_count: 1 },
      { category_id: null, category_name: 'Uncategorized', total_paise: 25_000, txn_count: 3 },
    ]);
    expect(rows[0]?.sharePercent).toBe(75);
    expect(rows[1]?.sharePercent).toBe(25);

    const zeroRows = transformExpenseCategoryRows([
      { category_id: '1', category_name: 'Misc', total_paise: 0, txn_count: 0 },
    ]);
    expect(zeroRows[0]?.sharePercent).toBe(0);
    expect(transformExpenseCategoryRows([])).toEqual([]);
  });
});
