import { useMemo } from 'react';
import { useQuery } from 'react-query';
import { expenseAPI } from '../../services/api';
import { authAPI } from '../../services/authService';
import { useAuth } from '../../contexts/AuthContext';
import { computePetStats } from '../../lib/petStats';

export const PET_EXPENSES_KEY = ['pet', 'expenses'];

/** Every game number on the device comes from the user's real expenses. */
export const usePetData = () => {
  const { user } = useAuth();
  const query = useQuery(PET_EXPENSES_KEY, () => expenseAPI.getExpenses({ limit: 1000 }), {
    enabled: !!user,
    staleTime: 30_000,
  });

  // Keyed on the current budget, so a change refetches the history.
  const history = useQuery(['pet', 'budget-history', user?.weekly_budget ?? null], authAPI.getBudgetHistory, {
    enabled: !!user,
    staleTime: 60_000,
  });

  const stats = useMemo(
    () => computePetStats(query.data ?? [], user?.weekly_budget ?? null, new Date(), history.data ?? []),
    [query.data, user?.weekly_budget, history.data]
  );

  return {
    expenses: query.data ?? [],
    budgetHistory: history.data ?? [],
    stats,
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
  };
};
