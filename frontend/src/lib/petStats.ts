import { MascotEmotion } from '../components/Mascot';

export type BudgetState = 'flush' | 'steady' | 'strained' | 'broke';

export const BUDGET_STATES: BudgetState[] = ['flush', 'steady', 'strained', 'broke'];

export const XP_PER_EXPENSE = 10;
export const MAX_LOGGED_XP_PER_DAY = 5 * XP_PER_EXPENSE;
export const XP_PER_WEEK_UNDER_BUDGET = 50;
export const XP_PER_LEVEL = 100;

/** Segments in every XP meter. */
export const XP_SEGMENTS = 10;

export interface XpFill {
  /** Segments lit now. */
  lit: number;
  /** Segments that were lit before the last save; the ones between blink as earned. */
  litBefore: number;
  /** The last save crossed into a new level, so the meter refills from zero. */
  leveled: boolean;
}

const segmentsFor = (xpIntoLevel: number) => Math.floor((xpIntoLevel / XP_PER_LEVEL) * XP_SEGMENTS);

/** How full the XP meter is, and which segments the last save (if any) earned. */
export const xpFill = (xpIntoLevel: number, level: number, prev: { xp: number; level: number } | null): XpFill => {
  const lit = segmentsFor(xpIntoLevel);
  if (!prev) return { lit, litBefore: lit, leveled: false };
  const leveled = level > prev.level;
  return { lit, litBefore: leveled ? 0 : segmentsFor(prev.xp % XP_PER_LEVEL), leveled };
};

const DAY_MS = 24 * 60 * 60 * 1000;

interface DatedAmount {
  date: string;
  amount: number;
}

export interface BudgetChange {
  weekly_budget: number;
  effective_from: string;
}

/** The budget in effect at `moment`: the latest change made at or before it. */
export const budgetAt = (history: BudgetChange[], moment: Date): number | null => {
  let found: number | null = null;
  let foundAt = -Infinity;
  for (const change of history) {
    const at = new Date(change.effective_from).getTime();
    if (at <= moment.getTime() && at >= foundAt) {
      found = change.weekly_budget;
      foundAt = at;
    }
  }
  return found;
};

export interface PetStats {
  weekSpent: number;
  weekCount: number;
  budget: number | null;
  remaining: number | null;
  /** Days left in the week, today included (Monday = 7, Sunday = 1). */
  daysLeft: number;
  state: BudgetState | null;
  xp: number;
  level: number;
  xpIntoLevel: number;
  streak: number;
}

/** Monday 00:00 local time of the week containing `date`. */
export const startOfWeek = (date: Date): Date => {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const offset = (start.getDay() + 6) % 7; // Monday = 0 … Sunday = 6
  start.setDate(start.getDate() - offset);
  return start;
};

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/** The share of the budget "used up" by the end of day `dayOfWeek` (1 = Monday … 7 = Sunday). */
const paceSpent = (budget: number, dayOfWeek: number) => (budget * dayOfWeek) / 7;

/** What should be left by the end of today if spending kept an even pace. */
export const paceLeft = (budget: number, dayOfWeek: number) => budget - paceSpent(budget, dayOfWeek);

/** Even split of what's left over the days left, today included. */
export const dailyAllowance = (remaining: number, daysLeft: number) =>
  daysLeft > 0 ? Math.max(0, remaining) / daysLeft : 0;

/**
 * Pace-aware budget state with a day's grace: the bunny only strains when
 * spending runs more than one day's allowance ahead of an even pace. Because
 * spending and pace both end at the budget on Sunday, following the daily
 * allowance from a steady week can never tip the mood to strained.
 */
export const budgetState = (spent: number, budget: number, dayOfWeek: number): BudgetState => {
  if (spent > budget) return 'broke';
  const pace = paceSpent(budget, dayOfWeek);
  if (spent > pace + budget / 7) return 'strained';
  if (spent <= pace / 2) return 'flush';
  return 'steady';
};

/** Flush is the bunny's good mood; Mascot.tsx maps each emotion to its drawing. */
export const moodFor = (state: BudgetState | null): MascotEmotion => {
  if (state === 'broke') return 'angry';
  if (state === 'strained') return 'sad';
  if (state === 'flush') return 'happy';
  return 'neutral';
};

export const computePetStats = (
  expenses: DatedAmount[],
  budget: number | null | undefined,
  now: Date = new Date(),
  budgetHistory: BudgetChange[] = []
): PetStats => {
  const weekStart = startOfWeek(now);
  const dayOfWeek = Math.floor((now.getTime() - weekStart.getTime()) / DAY_MS) + 1;
  const weekBudget = budget && budget > 0 ? budget : null;

  let weekSpent = 0;
  let weekCount = 0;
  const loggedPerDay = new Map<string, number>();
  const pastWeekTotals = new Map<number, number>();

  for (const { date, amount } of expenses) {
    const when = new Date(date);
    if (Number.isNaN(when.getTime())) continue;

    const key = dayKey(when);
    loggedPerDay.set(key, (loggedPerDay.get(key) ?? 0) + 1);

    const week = startOfWeek(when).getTime();
    if (week === weekStart.getTime()) {
      weekSpent += amount;
      weekCount += 1;
    } else if (week < weekStart.getTime()) {
      pastWeekTotals.set(week, (pastWeekTotals.get(week) ?? 0) + amount);
    }
  }

  let xp = 0;
  loggedPerDay.forEach((count) => {
    xp += Math.min(count * XP_PER_EXPENSE, MAX_LOGGED_XP_PER_DAY);
  });
  // Each finished week is judged against the budget in effect when it began,
  // so changing the budget can't earn XP for weeks already over.
  pastWeekTotals.forEach((total, week) => {
    const then = budgetAt(budgetHistory, new Date(week));
    if (then !== null && total <= then) xp += XP_PER_WEEK_UNDER_BUDGET;
  });

  // A streak survives until the end of the day after the last log.
  let streak = 0;
  const cursor = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!loggedPerDay.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (loggedPerDay.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    weekSpent,
    weekCount,
    budget: weekBudget,
    remaining: weekBudget === null ? null : weekBudget - weekSpent,
    daysLeft: 8 - dayOfWeek,
    state: weekBudget === null ? null : budgetState(weekSpent, weekBudget, dayOfWeek),
    xp,
    level: Math.floor(xp / XP_PER_LEVEL) + 1,
    xpIntoLevel: xp % XP_PER_LEVEL,
    streak,
  };
};
