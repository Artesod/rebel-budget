import { categoryTotals, inRange, weekdayAverages, weeklyTotals } from './report';

const x = (date: string, amount: number, category = 'Food') => ({ date, amount, category });

// Wednesday 1 October 2025
const NOW = new Date(2025, 9, 1, 12);

describe('weeklyTotals', () => {
  it('returns the last N weeks oldest first, with empty weeks and each week’s own budget', () => {
    const weeks = weeklyTotals(
      [x('2025-09-24T10:00:00', 20), x('2025-10-01T10:00:00', 5), x('2025-09-10T10:00:00', 99)],
      3,
      [{ weekly_budget: 80, effective_from: '2025-09-15T00:00:00' }],
      120,
      NOW
    );
    expect(weeks.map((w) => w.total)).toEqual([0, 20, 5]);
    expect(weeks.map((w) => w.budget)).toEqual([80, 80, 120]);
    expect(weeks[2].current).toBe(true);
  });
});

describe('inRange', () => {
  it('keeps expenses from the oldest week in range onwards', () => {
    const kept = inRange([x('2025-09-21T10:00:00', 1), x('2025-09-22T10:00:00', 2)], 2, NOW);
    expect(kept.map((k) => k.amount)).toEqual([2]);
  });
});

describe('categoryTotals', () => {
  it('ranks categories by total with their share', () => {
    const totals = categoryTotals([x('2025-10-01', 30, 'Food'), x('2025-10-01', 10, 'Transport'), x('2025-10-01', 10, 'Food')]);
    expect(totals[0]).toEqual({ category: 'Food', total: 40, share: 0.8 });
    expect(totals[1].category).toBe('Transport');
  });
});

describe('weekdayAverages', () => {
  it('averages spend per weekday, Monday first', () => {
    const avg = weekdayAverages([x('2025-09-29T10:00:00', 20), x('2025-09-22T10:00:00', 10)], 2);
    expect(avg[0]).toBe(15);
    expect(avg[6]).toBe(0);
  });
});
