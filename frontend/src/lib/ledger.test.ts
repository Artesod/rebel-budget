import { groupByWeek, matchesQuery, toDateInput } from './ledger';

const e = (id: number, date: string, amount: number, extra: Partial<{ description: string; category: string; notes: string }> = {}) => ({
  id,
  date,
  amount,
  description: extra.description ?? `Item ${id}`,
  category: extra.category ?? 'Food',
  notes: extra.notes,
});

// Wednesday 1 October 2025
const NOW = new Date(2025, 9, 1, 12);

describe('matchesQuery', () => {
  it('matches description, category or notes, ignoring case', () => {
    expect(matchesQuery(e(1, '2025-10-01T10:00:00', 5, { description: 'Lunch with Sam' }), 'lunch', '')).toBe(true);
    expect(matchesQuery(e(2, '2025-10-01T10:00:00', 5, { category: 'Transport' }), 'trans', '')).toBe(true);
    expect(matchesQuery(e(3, '2025-10-01T10:00:00', 5, { notes: 'birthday gift' }), 'GIFT', '')).toBe(true);
    expect(matchesQuery(e(4, '2025-10-01T10:00:00', 5), 'zzz', '')).toBe(false);
  });

  it('filters by exact category', () => {
    expect(matchesQuery(e(1, '2025-10-01T10:00:00', 5, { category: 'Food' }), '', 'Transport')).toBe(false);
  });
});

describe('groupByWeek', () => {
  it('groups newest first with week totals', () => {
    const weeks = groupByWeek(
      [e(1, '2025-09-24T10:00:00', 20), e(2, '2025-09-30T10:00:00', 5), e(3, '2025-10-01T10:00:00', 7)],
      [],
      100,
      NOW
    );
    expect(weeks.map((w) => w.total)).toEqual([12, 20]);
    expect(weeks[0].entries.map((x) => x.id)).toEqual([3, 2]);
  });

  it('gives the current week the live budget and past weeks the budget they began with', () => {
    const weeks = groupByWeek(
      [e(1, '2025-09-24T10:00:00', 20), e(2, '2025-10-01T10:00:00', 5), e(3, '2025-09-17T10:00:00', 5)],
      [
        { weekly_budget: 80, effective_from: '2025-09-20T00:00:00' },
        { weekly_budget: 300, effective_from: '2025-09-30T00:00:00' },
      ],
      300,
      NOW
    );
    expect(weeks.map((w) => w.budget)).toEqual([300, 80, null]);
  });
});

describe('toDateInput', () => {
  it('formats a local date for date inputs', () => {
    expect(toDateInput('2025-10-01T08:30:00')).toBe('2025-10-01');
  });
});
