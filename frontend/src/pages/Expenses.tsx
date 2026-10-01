import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from 'react-query';
import { expenseAPI } from '../services/api';
import { Expense } from '../types/expense';
import { usePetData, PET_EXPENSES_KEY } from '../components/pet/usePetData';
import { usePetUI } from '../components/pet/PetUIContext';
import PixelIcon from '../components/pet/PixelIcon';
import { formatMoney, formatMoneyExact, MAX_AMOUNT, parseAmount } from '../lib/money';
import { groupByWeek, LedgerWeek, matchesQuery, toDateInput } from '../lib/ledger';

const PAGE = 30;
const SEGMENTS = 10;
const UNDO_MS = 8000;

const dayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const weekLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

type Sort = 'newest' | 'largest';

/** Week header: the total against the budget that applied that week, drawn like the home meter. */
const WeekHeader: React.FC<{ week: LedgerWeek<Expense>; current: boolean }> = ({ week, current }) => {
  const { budget, total } = week;
  const left = budget === null ? null : budget - total;
  const over = left !== null && left < 0;
  const on = left === null || over ? 0 : Math.max(0, Math.min(SEGMENTS, Math.round((left / (budget as number)) * SEGMENTS)));
  const title = current ? 'This week' : `Week of ${weekLabel.format(week.start)}`;
  const summary =
    budget === null
      ? `${formatMoneyExact(total)} spent · no budget set then`
      : over
        ? `${formatMoneyExact(total)} spent · ${formatMoney(-(left as number))} over ${formatMoney(budget)}`
        : `${formatMoneyExact(total)} spent · ${formatMoney(left as number)} left of ${formatMoney(budget)}`;

  return (
    <div className="pet-week__head">
      <h3>{title}</h3>
      <p className="pet-week__sum">{summary}</p>
      {budget !== null && (
        <div className="pet-segments pet-segments--small" role="img" aria-label={`${title}: ${summary}`}>
          {Array.from({ length: SEGMENTS }, (_, i) => (
            <span key={i} className="pet-seg" style={{ '--i': i } as React.CSSProperties} data-on={i < on} data-over={over} />
          ))}
        </div>
      )}
    </div>
  );
};

interface EditorProps {
  expense: Expense;
  categories: string[];
  onDone: () => void;
  onDeleted: (expense: Expense) => void;
}

const Editor: React.FC<EditorProps> = ({ expense, categories, onDone, onDeleted }) => {
  const queryClient = useQueryClient();
  const [description, setDescription] = useState(expense.description);
  const [rawAmount, setRawAmount] = useState(expense.amount.toFixed(2));
  const [category, setCategory] = useState(expense.category);
  const [date, setDate] = useState(toDateInput(expense.date));
  const [notes, setNotes] = useState(expense.notes ?? '');
  const [error, setError] = useState<{ field: 'what' | 'amount' | 'date' | 'save'; text: string } | null>(null);
  const [busy, setBusy] = useState<'saving' | 'deleting' | null>(null);
  const firstRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstRef.current?.focus();
  }, [expense.id]);

  const options = useMemo(
    () => Array.from(new Set([...categories, expense.category])).filter(Boolean).sort(),
    [categories, expense.category]
  );

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseAmount(rawAmount);
    if (!description.trim()) return setError({ field: 'what', text: 'Add what it was for, like "Lunch".' });
    if (amount === null) return setError({ field: 'amount', text: 'Enter the amount you spent, like 12.50.' });
    if (amount > MAX_AMOUNT) return setError({ field: 'amount', text: `That's over ${formatMoney(MAX_AMOUNT)}. Check the amount.` });
    if (!date) return setError({ field: 'date', text: 'Pick the day you spent it.' });
    setBusy('saving');
    try {
      // Keep the original time of day unless the date itself changed.
      const sameDay = date === toDateInput(expense.date);
      await expenseAPI.updateExpense(expense.id, {
        description: description.trim(),
        amount,
        category,
        date: sameDay ? expense.date : `${date}T12:00:00`,
        notes: notes.trim() || undefined,
      });
      await queryClient.invalidateQueries(PET_EXPENSES_KEY);
      onDone();
    } catch {
      setError({ field: 'save', text: "Couldn't save your changes. Nothing was changed; check your connection and press Save again." });
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('deleting');
    try {
      await expenseAPI.deleteExpense(expense.id);
      await queryClient.invalidateQueries(PET_EXPENSES_KEY);
      onDeleted(expense);
    } catch {
      setError({ field: 'save', text: "Couldn't delete this expense. It's still logged; try again." });
      setBusy(null);
    }
  };

  const invalid = (field: string) => error?.field === field;

  return (
    <form className="pet-form pet-editor" onSubmit={save} onKeyDown={(e) => e.key === 'Escape' && onDone()} aria-labelledby="pet-editor-title" noValidate>
      <div className="pet-editor__head">
        <h2 id="pet-editor-title" className="pet-editor__title">
          Edit expense
        </h2>
        {/* Destructive action kept apart from Save, at the head of the editor. */}
        <button type="button" className="pet-lcdbutton pet-lcdbutton--quiet pet-lcdbutton--small" onClick={remove} disabled={busy !== null}>
          {busy === 'deleting' ? 'Deleting…' : 'Delete'}
        </button>
      </div>
      <div className="pet-field">
        <label htmlFor="pet-edit-what">For</label>
        <input
          ref={firstRef}
          id="pet-edit-what"
          className="pet-input"
          maxLength={120}
          value={description}
          onChange={(e) => {
            setDescription(e.target.value);
            setError(null);
          }}
          aria-invalid={invalid('what')}
          aria-describedby="pet-editor-feedback"
        />
      </div>
      <div className="pet-editor__row">
        <div className="pet-field">
          <label htmlFor="pet-edit-amount">Amount</label>
          <div className="pet-amount">
            <span aria-hidden="true">$</span>
            <input
              id="pet-edit-amount"
              className="pet-input pet-input--amount"
              inputMode="decimal"
              autoComplete="off"
              value={rawAmount}
              onChange={(e) => {
                setRawAmount(e.target.value);
                setError(null);
              }}
              aria-invalid={invalid('amount')}
              aria-describedby="pet-editor-feedback"
            />
          </div>
        </div>
        <div className="pet-field">
          <label htmlFor="pet-edit-date">Day</label>
          <input
            id="pet-edit-date"
            type="date"
            className="pet-input"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setError(null);
            }}
            aria-invalid={invalid('date')}
            aria-describedby="pet-editor-feedback"
          />
        </div>
      </div>
      <div className="pet-field">
        <label htmlFor="pet-edit-category">Category</label>
        <select id="pet-edit-category" className="pet-input pet-select" value={category} onChange={(e) => setCategory(e.target.value)}>
          {options.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <div className="pet-field">
        <label htmlFor="pet-edit-notes">Notes (optional)</label>
        <textarea id="pet-edit-notes" className="pet-input" rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
      <div id="pet-editor-feedback" aria-live="polite">
        {error && (
          <p className="pet-error" role="alert">
            <PixelIcon name="alert" pixel={3} />
            {error.text}
          </p>
        )}
      </div>
      <div className="pet-actions pet-editor__actions">
        <button type="submit" className="pet-lcdbutton" disabled={busy !== null}>
          {busy === 'saving' ? 'Saving…' : 'Save changes'}
        </button>
        <button type="button" className="pet-lcdbutton pet-lcdbutton--quiet" onClick={onDone} disabled={busy !== null}>
          Cancel
        </button>
      </div>
    </form>
  );
};

/** True at the width where the device shows a side column. */
const useWide = (query = '(min-width: 1024px)') => {
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);
  return wide;
};

const Expenses: React.FC = () => {
  const { expenses, budgetHistory, stats, isLoading, isError, refetch } = usePetData();
  const { openLog } = usePetUI();
  const queryClient = useQueryClient();
  const categoriesQuery = useQuery(['pet', 'categories'], expenseAPI.getCategories, { staleTime: 5 * 60_000 });

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const [shown, setShown] = useState(PAGE);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [deleted, setDeleted] = useState<Expense | null>(null);
  const [undoHeld, setUndoHeld] = useState(false);
  const [note, setNote] = useState('');

  const categories = useMemo(() => {
    const fromData = expenses.map((x) => x.category);
    return Array.from(new Set([...(categoriesQuery.data ?? []), ...fromData])).filter(Boolean).sort();
  }, [categoriesQuery.data, expenses]);

  const matching = useMemo(() => expenses.filter((x) => matchesQuery(x, query, category)), [expenses, query, category]);
  const visible = useMemo(() => {
    const ordered =
      sort === 'largest'
        ? [...matching].sort((a, b) => b.amount - a.amount)
        : [...matching].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return ordered.slice(0, shown);
  }, [matching, sort, shown]);
  const weeks = useMemo(
    () => (sort === 'newest' ? groupByWeek(visible, budgetHistory, stats.budget) : []),
    [sort, visible, budgetHistory, stats.budget]
  );

  const selected = expenses.find((x) => x.id === selectedId) ?? null;
  const wide = useWide();
  const filtered = query.trim() !== '' || category !== '';

  // Deleting shows an Undo instead of asking first; the clock stops while Undo has focus.
  useEffect(() => {
    if (!deleted || undoHeld) return;
    const timer = setTimeout(() => setDeleted(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [deleted, undoHeld]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(''), 6000);
    return () => clearTimeout(timer);
  }, [note]);

  useEffect(() => {
    setShown(PAGE);
  }, [query, category, sort]);

  const closeEditor = () => {
    const id = selectedId;
    setSelectedId(null);
    requestAnimationFrame(() => document.getElementById(`pet-row-${id}`)?.focus());
  };

  const onDeleted = (expense: Expense) => {
    setSelectedId(null);
    setDeleted(expense);
    setTimeout(() => document.getElementById('pet-restore')?.focus(), 60);
  };

  const restore = async () => {
    if (!deleted) return;
    const gone = deleted;
    setDeleted(null);
    try {
      await expenseAPI.createExpense({
        description: gone.description,
        amount: gone.amount,
        category: gone.category,
        date: gone.date,
        notes: gone.notes,
      });
      await queryClient.invalidateQueries(PET_EXPENSES_KEY);
      setNote(`Restored ${gone.description}.`);
    } catch {
      setNote(`Couldn't restore ${gone.description}. You can log it again with LOG.`);
    }
  };

  const currentWeekStart = useMemo(() => {
    const d = new Date();
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    return start.getTime();
  }, []);

  const row = (x: Expense) => (
    <li key={x.id}>
      <button
        id={`pet-row-${x.id}`}
        type="button"
        className="pet-ledger__row"
        aria-pressed={selectedId === x.id}
        onClick={() => setSelectedId(selectedId === x.id ? null : x.id)}
      >
        <span className="pet-rows__what">{x.description}</span>
        <span className="pet-rows__meta">
          {x.category} · {dayLabel.format(new Date(x.date))}
        </span>
        <span className="pet-rows__amount">{formatMoneyExact(x.amount)}</span>
      </button>
    </li>
  );

  let list: React.ReactNode;
  if (isLoading) {
    list = <p className="pet-empty">Loading the ledger…</p>;
  } else if (isError) {
    list = (
      <div className="pet-form">
        <p className="pet-error" role="alert">
          <PixelIcon name="alert" pixel={3} />
          Can't reach the server, so the ledger is empty for now.
        </p>
        <div className="pet-actions">
          <button type="button" className="pet-lcdbutton" onClick={() => refetch()}>
            Try again
          </button>
        </div>
      </div>
    );
  } else if (expenses.length === 0) {
    list = (
      <div className="pet-form">
        <p className="pet-empty">Nothing logged yet. Every expense you log lands here.</p>
        <div className="pet-actions">
          <button type="button" className="pet-lcdbutton" onClick={openLog}>
            Log an expense
          </button>
        </div>
      </div>
    );
  } else if (matching.length === 0) {
    list = (
      <div className="pet-form">
        <p className="pet-empty">
          Nothing matches{query.trim() ? ` "${query.trim()}"` : ''}
          {category ? ` in ${category}` : ''}.
        </p>
        <div className="pet-actions">
          <button
            type="button"
            className="pet-lcdbutton pet-lcdbutton--quiet"
            onClick={() => {
              setQuery('');
              setCategory('');
            }}
          >
            Clear search
          </button>
        </div>
      </div>
    );
  } else if (sort === 'newest') {
    list = weeks.map((week) => (
      <section key={week.start.getTime()} className="pet-week" aria-label={`Week of ${weekLabel.format(week.start)}`}>
        <WeekHeader week={week} current={week.start.getTime() === currentWeekStart} />
        <ul className="pet-rows pet-ledger__rows">{week.entries.map(row)}</ul>
      </section>
    ));
  } else {
    list = <ul className="pet-rows pet-ledger__rows">{visible.map(row)}</ul>;
  }

  const editor = selected && (
    <Editor key={selected.id} expense={selected} categories={categories} onDone={closeEditor} onDeleted={onDeleted} />
  );

  return (
    <div className="pet-device pet-device--ledger">
      <h1 className="pet-sr-only">All expenses</h1>
      <section className="pet-bezel" aria-label="Ledger">
        <div className="pet-lcd">
          <div className="pet-screen pet-screen--ledger">
            {/* On phones the editor takes over the glass, like log mode. */}
            {selected && !wide && editor}
            <div className="pet-ledger__list" hidden={!!selected && !wide}>
              <div className="pet-query" role="search">
                <label htmlFor="pet-search" className="pet-sr-only">
                  Search expenses
                </label>
                <div className="pet-search">
                  <input
                    id="pet-search"
                    type="search"
                    className="pet-input"
                    placeholder="Search what, category or notes"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
                  />
                  {query && (
                    <button
                      type="button"
                      className="pet-lcdbutton pet-lcdbutton--quiet pet-lcdbutton--small pet-search__clear"
                      onClick={() => {
                        setQuery('');
                        document.getElementById('pet-search')?.focus();
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="pet-query__row">
                  <label htmlFor="pet-filter" className="pet-sr-only">
                    Category
                  </label>
                  <select id="pet-filter" className="pet-input pet-select" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="">All categories</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <div className="pet-toggle" role="group" aria-label="Sort">
                    <button type="button" className="pet-lcdbutton pet-lcdbutton--small" aria-pressed={sort === 'newest'} onClick={() => setSort('newest')}>
                      Newest
                    </button>
                    <button type="button" className="pet-lcdbutton pet-lcdbutton--small" aria-pressed={sort === 'largest'} onClick={() => setSort('largest')}>
                      Largest
                    </button>
                  </div>
                </div>
                <p className="pet-query__count" aria-live="polite">
                  {isLoading
                    ? ''
                    : filtered
                      ? `${matching.length} of ${expenses.length} expenses · ${formatMoneyExact(matching.reduce((s, x) => s + x.amount, 0))}`
                      : `${expenses.length} expenses logged`}
                </p>
              </div>

              <div aria-live="polite">
                {deleted ? (
                  <div className="pet-feedline pet-feedline--left" onFocus={() => setUndoHeld(true)} onBlur={() => setUndoHeld(false)} onMouseEnter={() => setUndoHeld(true)} onMouseLeave={() => setUndoHeld(false)}>
                    <p className="pet-note">
                      Deleted {deleted.description} ({formatMoneyExact(deleted.amount)}).
                    </p>
                    <button
                      id="pet-restore"
                      type="button"
                      className="pet-lcdbutton pet-lcdbutton--quiet pet-lcdbutton--small"
                      onClick={restore}
                      aria-label={`Undo deleting ${deleted.description}`}
                    >
                      Undo
                    </button>
                  </div>
                ) : (
                  note && <p className="pet-note pet-note--left">{note}</p>
                )}
              </div>

              <div className="pet-ledger">{list}</div>

              {matching.length > shown && (
                <div className="pet-actions pet-actions--center">
                  <button type="button" className="pet-lcdbutton pet-lcdbutton--quiet" onClick={() => setShown(shown + PAGE)}>
                    Show {Math.min(PAGE, matching.length - shown)} more
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="pet-device__side">
        <section className="pet-strip pet-ledger__side" aria-label="Selected expense">
          {(wide && editor) || (
            <>
              <div className="pet-strip__head">
                <h2>Ledger</h2>
              </div>
              <p className="pet-empty">
                {expenses.length
                  ? 'Pick an expense to change or delete it.'
                  : 'Logged expenses show up here, grouped by week.'}
              </p>
              {expenses.length > 0 && (
                <dl className="pet-facts">
                  <div>
                    <dt>Logged</dt>
                    <dd>{expenses.length}</dd>
                  </div>
                  <div>
                    <dt>All-time total</dt>
                    <dd>{formatMoneyExact(expenses.reduce((s, x) => s + x.amount, 0))}</dd>
                  </div>
                  <div>
                    <dt>This week</dt>
                    <dd>{formatMoneyExact(stats.weekSpent)}</dd>
                  </div>
                </dl>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default Expenses;
