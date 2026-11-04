export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatMessage {
  message: string;
  /** Earlier messages, oldest first, so follow-up answers have context. The backend accepts up to 10. */
  history?: ChatHistoryMessage[];
  /** The browser's local time, like 2026-11-03T18:40:00, so "today" and "this week" match the dashboard. */
  client_now?: string;
}

/** An expense the assistant prepared. Nothing is saved until the user presses Save. */
export interface ExpenseDraft {
  amount: number;
  description: string;
  category: string;
  /** Local time, like 2026-11-03T18:40:00. */
  date: string;
}

export interface ChatResponse {
  response: string;
  context?: {
    total_spent_30_days?: number;
    expense_count?: number;
    top_categories?: Record<string, number>;
  };
  expense_draft?: ExpenseDraft | null;
}

export interface InsightsResponse {
  insights: string[];
  recommendations: string[];
  summary: {
    total_expenses: number;
    expense_count: number;
    period_days: number;
    average_daily_spend: number;
    category_breakdown: Record<string, number>;
    top_category: string;
  };
}

export interface CategorySuggestion {
  suggested_category: string;
}

export const ExpenseCategories = [
  "Food & Dining",
  "Transportation", 
  "Shopping",
  "Entertainment",
  "Bills & Utilities",
  "Healthcare",
  "Travel",
  "Education",
  "Groceries",
  "Gas",
  "Insurance",
  "Investment",
  "Other"
] as const;

export type ExpenseCategory = typeof ExpenseCategories[number]; 