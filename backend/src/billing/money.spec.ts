import {
  centsToAmount,
  roundHalfUp,
  sumLineItemsInCents,
  toCents,
} from './money';

describe('billing money helpers', () => {
  it('converts decimal amounts to exact cents', () => {
    expect(toCents('1234.56')).toBe(123456n);
    expect(toCents(0.1) + toCents(0.2)).toBe(30n);
  });

  it('rounds half cents up when calculating fractional-quantity parts', () => {
    const cents = sumLineItemsInCents([
      { quantityUsed: 0.1, unitCostAtUse: 0.15 },
    ]);
    expect(cents).toBe(2n);
    expect(centsToAmount(cents)).toBe(0.02);
  });

  it('rounds rational labor costs without floating-point arithmetic', () => {
    expect(roundHalfUp(100n * 2n, 3n)).toBe(67n);
    expect(roundHalfUp(100n * 1n, 3n)).toBe(33n);
  });
});
