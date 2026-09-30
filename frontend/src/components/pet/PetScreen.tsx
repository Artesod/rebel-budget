import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from 'react-query';
import { useAuth } from '../../contexts/AuthContext';
import { expenseAPI } from '../../services/api';
import { bunnyArt } from '../Mascot';
import { BUDGET_STATES, BudgetState, moodFor, PetStats } from '../../lib/petStats';
import { formatMoney, formatMoneyExact, MAX_AMOUNT, parseAmount } from '../../lib/money';
import PixelIcon, { PixelIconName } from './PixelIcon';
import { PET_EXPENSES_KEY } from './usePetData';
import { usePetUI } from './PetUIContext';
import TalkMode from './TalkMode';

const SEGMENTS = 10;

const STATE_ICON: Record<BudgetState, PixelIconName> = {
  flush: 'battery3',
  steady: 'battery2',
  strained: 'battery1',
  broke: 'battery0',
};

const MOOD_WORD: Record<string, string> = { happy: 'pleased', neutral: 'calm', sad: 'worried', angry: 'cross' };

/** How long the save reaction and its Undo stay on the glass. */
const FEED_MS = 8000;

/** The verdict gives the mood's reason; the meter below carries the totals. */
export const verdictFor = (stats: PetStats): string => {
  if (stats.state === null || stats.remaining === null) return '';
  const perDay = formatMoney(Math.floor(Math.max(stats.remaining, 0) / stats.daysLeft));
  const rest = stats.daysLeft === 1 ? 'today' : 'a day';
  switch (stats.state) {
    case 'flush':
      return `We're flush! Up to ${perDay} ${rest} and we stay that way.`;
    case 'steady':
      return `On track. About ${perDay} ${rest} keeps us steady.`;
    case 'strained':
      return `Easy now, we're ahead of pace. Try to stay under ${perDay} ${rest}.`;
    case 'broke':
      return "We're over this week. Every dollar we don't spend keeps the gap small. Fresh start Monday.";
  }
};

// Nearest segment: a nearly empty week reads empty, and only hatching means over.
const segmentsOn = (remaining: number, budget: number) =>
  Math.max(0, Math.min(SEGMENTS, Math.round((remaining / budget) * SEGMENTS)));

const StateRow: React.FC<{ state: BudgetState | null }> = ({ state }) => (
  <ul className="pet-states" aria-hidden="true">
    {BUDGET_STATES.map((s) => (
      <li key={s} data-lit={s === state}>
        <PixelIcon name={STATE_ICON[s]} pixel={3} />
        {s}
      </li>
    ))}
  </ul>
);

interface MeterProps {
  stats: PetStats;
  preview?: number | null;
  /** Remaining budget before the last save; its lost segments blink out. */
  fadeFrom?: number | null;
  onChangeBudget?: () => void;
}

const BudgetMeter: React.FC<MeterProps> = ({ stats, preview, fadeFrom, onChangeBudget }) => {
  if (stats.budget === null || stats.remaining === null) return null;
  const { budget, remaining } = stats;
  const previewing = !!preview;
  // While logging, the meter shows the week as it will be after this expense.
  const shown = previewing ? remaining - (preview as number) : remaining;
  const over = remaining < 0;
  const overAfter = shown < 0;
  const on = over ? 0 : segmentsOn(remaining, budget);
  const onAfter = overAfter ? 0 : segmentsOn(shown, budget);
  const onBefore = fadeFrom === null || fadeFrom === undefined || fadeFrom < 0 ? on : segmentsOn(fadeFrom, budget);
  const days = stats.daysLeft === 1 ? 'last day' : `${stats.daysLeft} days to go`;

  const label = previewing
    ? overAfter
      ? `After this expense: ${formatMoney(-shown)} over budget.`
      : `After this expense: ${formatMoney(shown)} left, ${onAfter} of ${SEGMENTS} segments.`
    : over
      ? `${formatMoney(-remaining)} over budget.`
      : `${formatMoney(remaining)} left, ${on} of ${SEGMENTS} segments.`;

  return (
    <div className="pet-meter">
      <div className="pet-meter__readout">
        <span className="pet-meter__big">
          {overAfter ? `${formatMoney(-shown)} over` : `${formatMoney(shown)} left`}
        </span>
        <span className="pet-meter__small">
          {previewing ? 'after this · ' : ''}of{' '}
          {onChangeBudget ? (
            <button
              type="button"
              className="pet-budgetlink"
              onClick={onChangeBudget}
              aria-label={`${formatMoney(budget)} weekly budget. Change it.`}
            >
              {formatMoney(budget)}
            </button>
          ) : (
            formatMoney(budget)
          )}
          {previewing ? '' : ` · ${days}`}
        </span>
      </div>
      <div className="pet-segments" role="img" aria-label={`Budget meter. ${label}`}>
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span
            key={i}
            className="pet-seg"
            style={{ '--i': i } as React.CSSProperties}
            data-on={i < on}
            data-over={over || (previewing && overAfter)}
            data-spend={previewing && (overAfter || (i < on && i >= onAfter))}
            data-fade={!previewing && !over && i >= on && i < onBefore}
          />
        ))}
      </div>
    </div>
  );
};

const BudgetSetup: React.FC<{ current: number | null; onDone: () => void; canCancel: boolean }> = ({ current, onDone, canCancel }) => {
  const { setWeeklyBudget } = useAuth();
  const [raw, setRaw] = useState(current ? String(current) : '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmount(raw);
    if (amount === null) {
      setError('Enter a weekly amount above $0, like 250.');
      return;
    }
    if (amount > MAX_AMOUNT) {
      setError(`Weekly budgets go up to ${formatMoney(MAX_AMOUNT)}. Check the amount.`);
      return;
    }
    setSaving(true);
    try {
      await setWeeklyBudget(amount);
      onDone();
    } catch {
      setError("Couldn't save your budget. Check your connection and press Set budget again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="pet-form" onSubmit={submit} onKeyDown={(e) => e.key === 'Escape' && canCancel && onDone()} noValidate>
      <div className="pet-field">
        <label htmlFor="pet-budget">Weekly budget</label>
        <div className="pet-amount">
          <span aria-hidden="true">$</span>
          <input
            ref={inputRef}
            id="pet-budget"
            className="pet-input pet-input--amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="250"
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              setError('');
            }}
            aria-invalid={!!error}
            aria-describedby={error ? 'pet-budget-error' : undefined}
          />
        </div>
      </div>
      {error && (
        <p id="pet-budget-error" className="pet-error" role="alert">
          <PixelIcon name="alert" pixel={3} />
          {error}
        </p>
      )}
      <div className="pet-actions">
        <button type="submit" className="pet-lcdbutton" disabled={saving}>
          {saving ? 'Saving…' : 'Set budget'}
        </button>
        {canCancel && (
          <button type="button" className="pet-lcdbutton pet-lcdbutton--quiet" onClick={onDone}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};

const LogMode: React.FC<{ stats: PetStats }> = ({ stats }) => {
  const { closeLog, setFeed } = usePetUI();
  const queryClient = useQueryClient();
  const [rawAmount, setRawAmount] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<{ field: 'amount' | 'what' | 'save'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const amountRef = useRef<HTMLInputElement>(null);
  const whatRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    amountRef.current?.focus();
  }, []);

  const amount = parseAmount(rawAmount);
  const overAfter = amount !== null && stats.remaining !== null && stats.remaining - amount < 0;

  const close = () => {
    closeLog();
    requestAnimationFrame(() => document.getElementById('pet-log-button')?.focus());
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount === null) {
      setError({ field: 'amount', text: 'Enter the amount you spent, like 12.50.' });
      amountRef.current?.focus();
      return;
    }
    if (amount > MAX_AMOUNT) {
      setError({ field: 'amount', text: `That's over ${formatMoney(MAX_AMOUNT)}. Check the amount and try again.` });
      amountRef.current?.focus();
      return;
    }
    if (!description.trim()) {
      setError({ field: 'what', text: 'Add what it was for, like "Lunch".' });
      whatRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      const before = { prevXp: stats.xp, prevLevel: stats.level, prevRemaining: stats.remaining };
      // 'Other' asks the backend to pick the category from the description.
      const created = await expenseAPI.createExpense({ amount, description: description.trim(), category: 'Other' });
      // Refetch first, so the reaction plays against the real new numbers.
      await queryClient.invalidateQueries(PET_EXPENSES_KEY);
      setFeed({ expenseId: created.id, amount, description: description.trim(), ...before, at: Date.now() });
      close();
    } catch {
      setError({ field: 'save', text: "Couldn't save this expense, so nothing was logged. Check your connection and press Save again." });
      setSaving(false);
    }
  };

  return (
    <div className="pet-screen">
      <div className="pet-log-head">
        <img src={bunnyArt(moodFor(stats.state))} alt="" />
        <h2 id="pet-log-title">What did we spend?</h2>
      </div>
      <form className="pet-form" onSubmit={submit} onKeyDown={(e) => e.key === 'Escape' && close()} aria-labelledby="pet-log-title" noValidate>
        <div className="pet-field">
          <label htmlFor="pet-amount">Amount</label>
          <div className="pet-amount">
            <span aria-hidden="true">$</span>
            <input
              ref={amountRef}
              id="pet-amount"
              className="pet-input pet-input--amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={rawAmount}
              onChange={(e) => {
                setRawAmount(e.target.value);
                setError(null);
              }}
              aria-invalid={error?.field === 'amount'}
              aria-describedby="pet-log-feedback"
            />
          </div>
        </div>
        <div className="pet-field">
          <label htmlFor="pet-what">For</label>
          <input
            ref={whatRef}
            id="pet-what"
            className="pet-input"
            autoComplete="off"
            placeholder="Lunch, bus fare, games…"
            maxLength={120}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setError(null);
            }}
            aria-invalid={error?.field === 'what'}
            aria-describedby="pet-log-feedback"
          />
        </div>
        <BudgetMeter stats={stats} preview={amount} />
        <div id="pet-log-feedback" aria-live="polite">
          {error ? (
            <p className="pet-error" role="alert">
              <PixelIcon name="alert" pixel={3} />
              {error.text}
            </p>
          ) : overAfter ? (
            <p className="pet-note pet-note--left">That takes us over this week's budget. You can still save it.</p>
          ) : null}
        </div>
        <div className="pet-actions">
          <button type="submit" className="pet-lcdbutton" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className="pet-lcdbutton pet-lcdbutton--quiet" onClick={close}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
};

interface PetScreenProps {
  stats: PetStats;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
}

const PetScreen: React.FC<PetScreenProps> = ({ stats, isLoading, isError, onRetry }) => {
  const { isLogging, isChatOpen, feed, setFeed } = usePetUI();
  const mood = moodFor(stats.state);
  const needsBudget = stats.budget === null;
  const queryClient = useQueryClient();
  const [editingBudget, setEditingBudget] = useState(false);
  // Only notes the bunny can back with this week's numbers show on the LCD.
  const [note, setNote] = useState('');
  const [undoing, setUndoing] = useState(false);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(''), 6000);
    return () => clearTimeout(timer);
  }, [note]);

  // The save reaction and its Undo expire together.
  useEffect(() => {
    if (!feed) return;
    const timer = setTimeout(() => setFeed(null), Math.max(0, feed.at + FEED_MS - Date.now()));
    return () => clearTimeout(timer);
  }, [feed, setFeed]);

  const undo = async () => {
    if (!feed) return;
    setUndoing(true);
    try {
      await expenseAPI.deleteExpense(feed.expenseId);
      await queryClient.invalidateQueries(PET_EXPENSES_KEY);
      setNote(`Removed ${formatMoneyExact(feed.amount)} for ${feed.description}.`);
      setFeed(null);
      requestAnimationFrame(() => document.getElementById('pet-log-button')?.focus());
    } catch {
      setNote("Couldn't undo, so the expense is still logged. You can remove it from All expenses.");
      setFeed(null);
    } finally {
      setUndoing(false);
    }
  };

  // Screen readers hear which mode the LCD switched to.
  const modeName = isChatOpen ? 'talk' : isLogging && !needsBudget ? 'log' : 'home';
  const [announcement, setAnnouncement] = useState('');
  const lastMode = useRef(modeName);
  useEffect(() => {
    if (lastMode.current === modeName) return;
    lastMode.current = modeName;
    setAnnouncement(
      modeName === 'log'
        ? 'Log mode. Enter the amount and what it was for.'
        : modeName === 'talk'
          ? 'Talk mode. Ask the bunny about your spending.'
          : 'Back to the budget screen.'
    );
  }, [modeName]);

  const gain = feed ? Math.max(0, stats.xp - feed.prevXp) : 0;
  const leveled = !!feed && stats.level > feed.prevLevel;
  const feedLine = feed
    ? `Logged ${formatMoneyExact(feed.amount)} for ${feed.description}. ${
        leveled
          ? `+${gain} XP, and that's level ${stats.level}!`
          : gain > 0
            ? `+${gain} XP.`
            : "Today's XP is maxed, but it still counts toward the week."
      }`
    : '';


  // LOG pressed before a budget exists: send the user to the budget field.
  // isLogging stays set, so log mode opens once the budget is saved.
  useEffect(() => {
    if (isLogging && needsBudget) document.getElementById('pet-budget')?.focus();
  }, [isLogging, needsBudget]);

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <div className="pet-screen">
        <StateRow state={null} />
        <div className="pet-stage">
          <p className="pet-verdict">Waking up…</p>
        </div>
      </div>
    );
  } else if (isError) {
    body = (
      <div className="pet-screen">
        <StateRow state={null} />
        <div className="pet-stage">
          <img className="pet-bunny" src={bunnyArt('sad')} alt="Budget bunny, looking worried" />
        </div>
        <p className="pet-verdict" role="alert">
          Can't reach the server, so I can't count this week yet.
        </p>
        <div className="pet-actions pet-actions--center">
          <button type="button" className="pet-lcdbutton" onClick={onRetry}>
            Try again
          </button>
        </div>
      </div>
    );
  } else if (isChatOpen) {
    body = <TalkMode stats={stats} />;
  } else if (isLogging && !needsBudget) {
    body = <LogMode stats={stats} />;
  } else if (needsBudget || editingBudget) {
    body = (
      <div className="pet-screen">
        <div className="pet-stage">
          <img className="pet-bunny" src={bunnyArt('neutral')} alt="Budget bunny, looking calm" />
        </div>
        <p className="pet-verdict">
          {!needsBudget
            ? 'New weekly budget? My mood follows it from now on.'
            : isLogging
              ? 'First, a weekly budget. Then we can log.'
              : "Hi! I'm your budget bunny. How much can we spend each week?"}
        </p>
        <BudgetSetup current={stats.budget} canCancel={!needsBudget} onDone={() => setEditingBudget(false)} />
      </div>
    );
  } else {
    body = (
      <div className="pet-screen">
        <StateRow state={stats.state} />
        <div className="pet-stage">
          <img
            key={`bunny-${feed?.at ?? 'idle'}`}
            className={`pet-bunny${feed && stats.state !== 'broke' ? ' pet-bunny--hop' : ''}`}
            src={bunnyArt(mood)}
            alt={`Budget bunny, looking ${MOOD_WORD[mood] ?? 'calm'}`}
          />
          {feed && gain > 0 && (
            <span key={`stamp-${feed.at}`} className={`pet-stamp${leveled ? ' pet-stamp--level' : ''}`} aria-hidden="true">
              {leveled ? `Level ${stats.level}!` : `+${gain} XP`}
            </span>
          )}
        </div>
        <div aria-live="polite">
          <p className="pet-verdict">
            <span className="pet-sr-only">Budget mood: {stats.state}. </span>
            {verdictFor(stats)}
          </p>
          {feed ? (
            <div className="pet-feedline">
              <p className="pet-note">{feedLine}</p>
              <button type="button" className="pet-lcdbutton pet-lcdbutton--quiet pet-lcdbutton--small" onClick={undo} disabled={undoing}>
                {undoing ? 'Undoing…' : 'Undo'}
              </button>
            </div>
          ) : (
            note && <p className="pet-note">{note}</p>
          )}
        </div>
        <BudgetMeter stats={stats} fadeFrom={feed?.prevRemaining} onChangeBudget={() => setEditingBudget(true)} />
      </div>
    );
  }

  return (
    <section className="pet-bezel" aria-label="Budget bunny">
      <p className="pet-sr-only" aria-live="polite">
        {announcement}
      </p>
      <div className="pet-lcd">{body}</div>
    </section>
  );
};

export default PetScreen;
