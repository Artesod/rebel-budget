import { BudgetChange, budgetAt, startOfWeek } from './petStats';

interface Dated {
  date: string;
  amount: number;
  category: string;
}

export interface WeekTotal {
  start: Date;
  total: number;
  budget: number | null;
  current: boolean;
}

export interface CategoryTotal {
  category: string;
  total: number;
  share: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The last `count` weeks, oldest first, including empty ones and the current week. */
export const weeklyTotals = (
  expenses: Dated[],
  count: number,
  history: BudgetChange[],
  currentBudget: number | null,
  now: Date = new Date()
): WeekTotal[] => {
  const thisWeek = startOfWeek(now);
  const weeks: WeekTotal[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - i * 7);
    const current = i === 0;
    weeks.push({ start, total: 0, budget: current ? currentBudget : budgetAt(history, start), current });
  }
  const byStart = new Map(weeks.map((w) => [w.start.getTime(), w]));
  for (const x of expenses) {
    const when = new Date(x.date);
    if (Number.isNaN(when.getTime())) continue;
    const week = byStart.get(startOfWeek(when).getTime());
    if (week) week.total += x.amount;
  }
  return weeks;
};

/** Expenses from the start of the oldest week in range. */
export const inRange = <T extends Dated>(expenses: T[], weeks: number, now: Date = new Date()): T[] => {
  const from = startOfWeek(now).getTime() - (weeks - 1) * 7 * DAY_MS;
  return expenses.filter((x) => new Date(x.date).getTime() >= from);
};

/** Categories by total, largest first. */
export const categoryTotals = (expenses: Dated[]): CategoryTotal[] => {
  const totals = new Map<string, number>();
  let sum = 0;
  for (const x of expenses) {
    totals.set(x.category, (totals.get(x.category) ?? 0) + x.amount);
    sum += x.amount;
  }
  return Array.from(totals.entries())
    .map(([category, total]) => ({ category, total, share: sum ? total / sum : 0 }))
    .sort((a, b) => b.total - a.total);
};

/** Average spend per weekday (Monday first) across the weeks in range. */
export const weekdayAverages = (expenses: Dated[], weeks: number): number[] => {
  const sums = [0, 0, 0, 0, 0, 0, 0];
  for (const x of expenses) {
    const when = new Date(x.date);
    if (Number.isNaN(when.getTime())) continue;
    sums[(when.getDay() + 6) % 7] += x.amount;
  }
  return sums.map((s) => (weeks > 0 ? s / weeks : 0));
};
