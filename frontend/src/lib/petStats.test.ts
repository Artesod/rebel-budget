import {
  budgetState,
  computePetStats,
  moodFor,
  startOfWeek,
  XP_PER_EXPENSE,
  XP_PER_WEEK_UNDER_BUDGET,
} from './petStats';

const expense = (date: string, amount: number) => ({ date, amount });

// Wednesday 1 October 2025, midday local time
const NOW = new Date(2025, 9, 1, 12, 0, 0);

describe('startOfWeek', () => {
  it('returns Monday 00:00 of the same week', () => {
    const monday = startOfWeek(NOW);
    expect(monday.getDay()).toBe(1);
    expect(monday.getDate()).toBe(29);
    expect(monday.getHours()).toBe(0);
  });

  it('treats Sunday as the last day of the week', () => {
    const sunday = new Date(2025, 9, 5, 9);
    expect(startOfWeek(sunday).getDate()).toBe(29);
  });
});

describe('budgetState', () => {
  // Wednesday is day 3 of 7, so pace is 3/7 of the budget
  it('is flush when spending is at most half of pace', () => {
    expect(budgetState(40, 210, 3)).toBe('flush');
  });

  it('is steady between half pace and pace', () => {
    expect(budgetState(80, 210, 3)).toBe('steady');
  });

  it('is strained when ahead of pace', () => {
    expect(budgetState(100, 210, 3)).toBe('strained');
  });

  it('is strained when less than 15% of the budget is left', () => {
    expect(budgetState(185, 210, 7)).toBe('strained');
  });

  it('is broke when over budget', () => {
    expect(budgetState(211, 210, 7)).toBe('broke');
  });
});

describe('moodFor', () => {
  it('maps budget states to the bunny GIF emotions', () => {
    expect(moodFor('flush')).toBe('happy');
    expect(moodFor('steady')).toBe('neutral');
    expect(moodFor('strained')).toBe('sad');
    expect(moodFor('broke')).toBe('angry');
  });
});

describe('computePetStats', () => {
  it('sums only this week and reports days left including today', () => {
    const stats = computePetStats(
      [expense('2025-09-30T10:00:00', 20), expense('2025-10-01T08:00:00', 15), expense('2025-09-28T10:00:00', 99)],
      100,
      NOW
    );
    expect(stats.weekSpent).toBe(35);
    expect(stats.remaining).toBe(65);
    expect(stats.daysLeft).toBe(5);
    expect(stats.weekCount).toBe(2);
  });

  it('has no state without a budget', () => {
    const stats = computePetStats([expense('2025-10-01T08:00:00', 15)], null, NOW);
    expect(stats.state).toBeNull();
    expect(stats.remaining).toBeNull();
  });

  it('awards XP per expense, capped per day', () => {
    const today = Array.from({ length: 7 }, () => expense('2025-10-01T08:00:00', 1));
    const stats = computePetStats(today, null, NOW);
    expect(stats.xp).toBe(5 * XP_PER_EXPENSE);
  });

  it('awards bonus XP for each finished week at or under the budget in effect when it started', () => {
    const stats = computePetStats(
      [expense('2025-09-24T10:00:00', 50), expense('2025-09-17T10:00:00', 500)],
      100,
      NOW,
      [{ weekly_budget: 100, effective_from: '2025-09-01T00:00:00' }]
    );
    expect(stats.xp).toBe(2 * XP_PER_EXPENSE + XP_PER_WEEK_UNDER_BUDGET);
  });

  it('never re-judges past weeks when the budget is raised', () => {
    const stats = computePetStats(
      [expense('2025-09-24T10:00:00', 150)],
      500,
      NOW,
      [
        { weekly_budget: 100, effective_from: '2025-09-01T00:00:00' },
        { weekly_budget: 500, effective_from: '2025-10-01T09:00:00' },
      ]
    );
    expect(stats.xp).toBe(XP_PER_EXPENSE);
  });

  it('gives no week bonus for weeks that started before any budget existed', () => {
    const stats = computePetStats(
      [expense('2025-09-24T10:00:00', 10)],
      100,
      NOW,
      [{ weekly_budget: 100, effective_from: '2025-09-23T09:00:00' }]
    );
    expect(stats.xp).toBe(XP_PER_EXPENSE);
  });

  it('derives level from XP, 100 XP per level', () => {
    const many = Array.from({ length: 12 }, (_, i) =>
      expense(`2025-09-${String(10 + i).padStart(2, '0')}T10:00:00`, 1)
    );
    const stats = computePetStats(many, null, NOW);
    expect(stats.xp).toBe(120);
    expect(stats.level).toBe(2);
    expect(stats.xpIntoLevel).toBe(20);
  });

  it('counts a streak of consecutive logging days ending today or yesterday', () => {
    const stats = computePetStats(
      [expense('2025-09-30T10:00:00', 1), expense('2025-09-29T10:00:00', 1), expense('2025-09-27T10:00:00', 1)],
      null,
      NOW
    );
    expect(stats.streak).toBe(2);
  });

  it('breaks the streak when the last log is older than yesterday', () => {
    const stats = computePetStats([expense('2025-09-28T10:00:00', 1)], null, NOW);
    expect(stats.streak).toBe(0);
  });
});
