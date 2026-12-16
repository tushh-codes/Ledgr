import { describe, expect, it } from 'vitest';
import { buildWhatsAppPartySummary } from './api';

describe('parties helpers', () => {
  it('formats WhatsApp party summary cleanly across receivable and settled states', () => {
    const receivable = buildWhatsAppPartySummary(
      'Ganesh Traders',
      'Sharma Hardware',
      500_000,
      200_000,
      300_000,
    );

    expect(receivable).toContain('*Ganesh Traders*');
    expect(receivable).toContain('Party: Sharma Hardware');
    expect(receivable).toContain('₹5,000.00');
    expect(receivable).toContain('₹2,000.00');
    expect(receivable).toContain('*Balance Due: ₹3,000.00*');

    const settled = buildWhatsAppPartySummary('Ganesh Traders', 'Verma Bros', 15_050, 15_050, 0);
    expect(settled).toContain('₹150.50');
    expect(settled).toContain('*Balance Due: ₹0.00*');
  });
});
