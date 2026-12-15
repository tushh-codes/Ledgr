import { describe, expect, it } from 'vitest';
import { buildWhatsAppPartySummary } from './api';

describe('parties helpers', () => {
  it('formats WhatsApp party summary cleanly in INR', () => {
    const text = buildWhatsAppPartySummary(
      'Ganesh Traders',
      'Sharma Hardware',
      500_000,
      200_000,
      300_000,
    );

    expect(text).toContain('*Ganesh Traders*');
    expect(text).toContain('Party: Sharma Hardware');
    expect(text).toContain('₹5,000.00');
    expect(text).toContain('₹2,000.00');
    expect(text).toContain('₹3,000.00');
  });
});
