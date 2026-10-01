import React from 'react';
import { Link } from 'react-router-dom';
import { Expense } from '../../types/expense';
import { PetStats, XP_PER_EXPENSE, XP_PER_LEVEL, XP_PER_WEEK_UNDER_BUDGET, MAX_LOGGED_XP_PER_DAY } from '../../lib/petStats';
import { formatMoneyExact } from '../../lib/money';
import PixelIcon from './PixelIcon';
import { usePetUI } from './PetUIContext';

const SEGMENTS = 10;

const dayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

export const RecentLog: React.FC<{ expenses: Expense[]; isLoading: boolean; hasBudget: boolean }> = ({ expenses, isLoading, hasBudget }) => {
  const recent = expenses.slice(0, 5);

  return (
    <section className="pet-strip" aria-labelledby="pet-recent-title">
      <div className="pet-strip__head">
        <h2 id="pet-recent-title">Recent log</h2>
        {expenses.length > 0 && (
          <Link className="pet-link" to="/expenses">
            All expenses
          </Link>
        )}
      </div>
      {isLoading ? (
        <p className="pet-empty">Loading…</p>
      ) : recent.length === 0 ? (
        <p className="pet-empty">
          {hasBudget ? "Nothing logged yet. Press LOG and I'll start counting." : 'Nothing logged yet. Set a weekly budget first, then press LOG.'}
        </p>
      ) : (
        <ul className="pet-rows">
          {recent.map((expense) => (
            <li key={expense.id}>
              <span className="pet-rows__what">{expense.description}</span>
              <span className="pet-rows__meta">
                {expense.category} · {dayLabel.format(new Date(expense.date))}
              </span>
              <span className="pet-rows__amount">{formatMoneyExact(expense.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export const ProgressStrip: React.FC<{ stats: PetStats }> = ({ stats }) => {
  const { feed } = usePetUI();
  const lit = Math.floor((stats.xpIntoLevel / XP_PER_LEVEL) * SEGMENTS);
  // Segments earned by the last save blink on; a level-up refills from zero.
  const leveled = !!feed && stats.level > feed.prevLevel;
  const litBefore = !feed ? lit : leveled ? 0 : Math.floor(((feed.prevXp % XP_PER_LEVEL) / XP_PER_LEVEL) * SEGMENTS);

  return (
    <section className="pet-strip" aria-labelledby="pet-progress-title">
      <div className="pet-strip__head">
        <h2 id="pet-progress-title" className="pet-progress__level">
          Level {stats.level}
        </h2>
        <span className="pet-progress__line pet-streak">
          <PixelIcon name="flame" pixel={3} />
          {stats.streak === 0 ? 'No streak yet' : stats.streak === 1 ? '1 day streak' : `${stats.streak} day streak`}
        </span>
      </div>
      <div className="pet-progress">
        <span className={leveled ? 'pet-levelup' : undefined} key={`star-${feed?.at ?? 0}`}>
          <PixelIcon name="star" pixel={4} />
        </span>
        <div className="pet-progress__xp">
          <div
            className="pet-segments"
            role="progressbar"
            aria-label="Experience toward next level"
            aria-valuemin={0}
            aria-valuemax={XP_PER_LEVEL}
            aria-valuenow={stats.xpIntoLevel}
          >
            {Array.from({ length: SEGMENTS }, (_, i) => (
              <span
                key={`${feed?.at ?? 0}-${i}`}
                className="pet-seg"
                style={{ '--i': i } as React.CSSProperties}
                data-on={i < lit}
                data-earned={i < lit && i >= litBefore}
              />
            ))}
          </div>
          <span className="pet-progress__line">
            {stats.xpIntoLevel} / {XP_PER_LEVEL} XP to level {stats.level + 1}
          </span>
        </div>
      </div>
      <details className="pet-help">
        <summary>
          <PixelIcon name="arrow" pixel={3} />
          How my mood and XP work
        </summary>
        <p>
          My mood compares this week's spending with an even pace: your weekly budget spread over 7 days, Monday to
          Sunday. The small mark above the meter shows where that pace leaves us tonight.
        </p>
        <ul>
          <li>Flush: we've spent half the pace or less.</li>
          <li>Steady: we're within a day's allowance of the pace.</li>
          <li>Strained: we're more than a day's allowance ahead of the pace.</li>
          <li>Broke: we're over the weekly budget.</li>
        </ul>
        <p>Spend no more than the daily amount I suggest and I'll stay steady.</p>
        <p>XP comes from logging:</p>
        <ul>
          <li>
            +{XP_PER_EXPENSE} XP for each expense you log (up to {MAX_LOGGED_XP_PER_DAY} XP a day).
          </li>
          <li>+{XP_PER_WEEK_UNDER_BUDGET} XP for every finished week at or under your budget.</li>
          <li>Log on consecutive days to grow your streak.</li>
        </ul>
      </details>
    </section>
  );
};
