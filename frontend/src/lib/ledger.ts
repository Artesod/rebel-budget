import { BudgetChange, budgetAt, startOfWeek } from './petStats';

export interface LedgerEntry {
  id: number;
  description: string;
  amount: number;
  category: string;
  date: string;
  notes?: string;
}

export interface LedgerWeek<T extends LedgerEntry> {
  start: Date;
  total: number;
  budget: number | null;
  entries: T[];
}

/** Case-insensitive match on what, category and notes. */
export const matchesQuery = (entry: LedgerEntry, query: string, category: string) => {
  if (category && entry.category !== category) return false;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [entry.description, entry.category, entry.notes ?? ''].some((field) => field.toLowerCase().includes(q));
};

/**
 * Newest first, grouped into Monday-to-Sunday weeks. Each week carries the
 * budget in effect when it began, so old weeks aren't judged by today's budget.
 */
export const groupByWeek = <T extends LedgerEntry>(
  entries: T[],
  history: BudgetChange[],
  currentBudget: number | null,
  now: Date = new Date()
): LedgerWeek<T>[] => {
  const thisWeek = startOfWeek(now).getTime();
  const weeks = new Map<number, LedgerWeek<T>>();
  const sorted = [...entries].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  for (const entry of sorted) {
    const when = new Date(entry.date);
    if (Number.isNaN(when.getTime())) continue;
    const start = startOfWeek(when);
    const key = start.getTime();
    let week = weeks.get(key);
    if (!week) {
      // The current week follows the live budget; finished weeks keep theirs.
      const budget = key === thisWeek ? currentBudget : budgetAt(history, start);
      week = { start, total: 0, budget, entries: [] };
      weeks.set(key, week);
    }
    week.total += entry.amount;
    week.entries.push(entry);
  }

  return Array.from(weeks.values()).sort((a, b) => b.start.getTime() - a.start.getTime());
};

/** yyyy-mm-dd in local time, for date inputs. */
export const toDateInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
