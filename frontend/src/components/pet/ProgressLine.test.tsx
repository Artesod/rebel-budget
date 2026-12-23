import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProgressLine from './ProgressLine';
import { computePetStats } from '../../lib/petStats';

const base = computePetStats([], null, new Date(), []);

test('links to stats with a full spoken summary', () => {
  render(
    <MemoryRouter>
      <ProgressLine stats={{ ...base, level: 4, xpIntoLevel: 40, streak: 3 }} feed={null} />
    </MemoryRouter>
  );
  const link = screen.getByRole('link', { name: 'Level 4, 40 of 100 XP, 3 day streak. Open stats.' });
  expect(link).toHaveAttribute('href', '/analytics');
});

test('zero streak reads naturally', () => {
  render(
    <MemoryRouter>
      <ProgressLine stats={{ ...base, level: 1, xpIntoLevel: 0, streak: 0 }} feed={null} />
    </MemoryRouter>
  );
  expect(screen.getByRole('link', { name: 'Level 1, 0 of 100 XP, no streak. Open stats.' })).toBeInTheDocument();
});

test('marks segments earned by the last save', () => {
  const feed = { expenseId: 1, amount: 5, description: 'x', prevXp: 30, prevLevel: 4, prevRemaining: null, prevState: null, at: 1 };
  const { container } = render(
    <MemoryRouter>
      <ProgressLine stats={{ ...base, level: 4, xpIntoLevel: 40, streak: 1 }} feed={feed} />
    </MemoryRouter>
  );
  expect(container.querySelectorAll('[data-earned="true"]')).toHaveLength(1);
  expect(container.querySelectorAll('[data-on="true"]')).toHaveLength(4);
});
