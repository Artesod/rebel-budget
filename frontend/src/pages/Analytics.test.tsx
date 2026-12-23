import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Analytics from './Analytics';
import { computePetStats, PetStats } from '../lib/petStats';
import { usePetData } from '../components/pet/usePetData';
import { Expense } from '../types/expense';

jest.mock('../components/pet/usePetData');
jest.mock('../components/pet/PetUIContext', () => ({
  usePetUI: () => ({ openLog: jest.fn(), feed: null }),
}));

const base = computePetStats([], 200, new Date(), []);

const mockData = ({ expenses, stats }: { expenses: Expense[]; stats: PetStats }) => {
  (usePetData as jest.Mock).mockReturnValue({
    expenses,
    budgetHistory: [],
    stats,
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  });
};

const oneExpense = {
  id: 1,
  description: 'Coffee',
  amount: 4.5,
  category: 'Food',
  date: new Date().toISOString(),
} as Expense;

test('shows level progress above the report', () => {
  mockData({ expenses: [oneExpense], stats: { ...base, level: 3 } });
  render(
    <MemoryRouter>
      <Analytics />
    </MemoryRouter>
  );
  expect(screen.getByRole('heading', { name: 'Level 3' })).toBeInTheDocument();
  expect(screen.getByText('How my mood and XP work')).toBeInTheDocument();
});

test('shows level progress even with no expenses', () => {
  mockData({ expenses: [], stats: { ...base, level: 1 } });
  render(
    <MemoryRouter>
      <Analytics />
    </MemoryRouter>
  );
  expect(screen.getByRole('heading', { name: 'Level 1' })).toBeInTheDocument();
});
