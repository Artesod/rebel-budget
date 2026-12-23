import React, { useMemo, useState } from 'react';
import { usePetData } from '../components/pet/usePetData';
import { usePetUI } from '../components/pet/PetUIContext';
import PixelIcon from '../components/pet/PixelIcon';
import Bunny from '../components/pet/Bunny';
import { ProgressStrip } from '../components/pet/Strips';
import { moodFor } from '../lib/petStats';
import { formatMoney, formatMoneyExact } from '../lib/money';
import { categoryTotals, inRange, weekdayAverages, weeklyTotals } from '../lib/report';

const RANGES = [4, 8, 12] as const;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const dayMonth = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

/** One ink, stepped by density: the largest category is darkest. */
const densityFor = (rank: number) => Math.max(0.28, 1 - rank * 0.16);

const Analytics: React.FC = () => {
  const { expenses, budgetHistory, stats, isLoading, isError, refetch } = usePetData();
  const { openLog } = usePetUI();
  const [range, setRange] = useState<(typeof RANGES)[number]>(8);

  const weeks = useMemo(
    () => weeklyTotals(expenses, range, budgetHistory, stats.budget),
    [expenses, range, budgetHistory, stats.budget]
  );
  const scoped = useMemo(() => inRange(expenses, range), [expenses, range]);
  const categories = useMemo(() => categoryTotals(scoped).slice(0, 6), [scoped]);
  const weekdays = useMemo(() => weekdayAverages(scoped, range), [scoped, range]);

  const scale = Math.max(1, ...weeks.map((w) => Math.max(w.total, w.budget ?? 0)));
  const dayScale = Math.max(1, ...weekdays);
  // Weeks before the first logged expense aren't "cheap weeks", they're before the app; skip them.
  const firstLogged = expenses.reduce((min, x) => Math.min(min, new Date(x.date).getTime()), Infinity);
  const finished = weeks.filter((w) => !w.current && w.start.getTime() + 7 * 24 * 3600 * 1000 > firstLogged);
  const judged = finished.filter((w) => w.budget !== null);
  const under = judged.filter((w) => w.total <= (w.budget as number)).length;
  const average = finished.length ? finished.reduce((s, w) => s + w.total, 0) / finished.length : 0;
  const biggest = scoped.reduce<(typeof scoped)[number] | null>((top, x) => (!top || x.amount > top.amount ? x : top), null);
  const priciestDay = weekdays.some((d) => d > 0) ? WEEKDAY_NAMES[weekdays.indexOf(Math.max(...weekdays))] : null;

  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const sentences = [
    judged.length
      ? `${under} of ${plural(judged.length, 'finished week')} stayed under budget.`
      : finished.length
        ? `${plural(finished.length, 'finished week')} so far, none with a budget set yet.`
        : 'No finished weeks yet. Check back after Sunday.',
    finished.length ? `A typical week costs about ${formatMoney(Math.round(average))}.` : null,
    categories[0] ? `${categories[0].category} is ${Math.round(categories[0].share * 100)}% of the spending.` : null,
    priciestDay ? `${priciestDay} costs the most.` : null,
    biggest ? `Biggest single expense: ${formatMoneyExact(biggest.amount)} for ${biggest.description}.` : null,
  ].filter(Boolean) as string[];

  if (isLoading || isError || expenses.length === 0) {
    return (
      <div className="pet-device pet-device--stats">
        <h1 className="pet-sr-only">Stats</h1>
        <ProgressStrip stats={stats} />
        <section className="pet-bezel" aria-label="Report">
          <div className="pet-lcd">
            <div className="pet-screen pet-screen--report">
              <h2 className="pet-editor__title">Report</h2>
              {isLoading ? (
                <p className="pet-empty">Printing your report…</p>
              ) : isError ? (
                <>
                  <p className="pet-error" role="alert">
                    <PixelIcon name="alert" pixel={3} />
                    Can't reach the server, so there's nothing to report yet.
                  </p>
                  <div className="pet-actions">
                    <button type="button" className="pet-lcdbutton" onClick={() => refetch()}>
                      Try again
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="pet-empty">No expenses yet, so no report. Log a few and I'll show how your weeks compare.</p>
                  <div className="pet-actions">
                    <button type="button" className="pet-lcdbutton" onClick={openLog}>
                      Log an expense
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="pet-device pet-device--stats">
      <h1 className="pet-sr-only">Stats</h1>
      <ProgressStrip stats={stats} />
      <section className="pet-bezel" aria-label="Report">
        <div className="pet-lcd">
          <div className="pet-screen pet-screen--report">
            <div className="pet-report__head">
              <h2 className="pet-editor__title">Report</h2>
              <div className="pet-toggle" role="group" aria-label="Range">
                {RANGES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className="pet-lcdbutton pet-lcdbutton--small"
                    aria-pressed={range === r}
                    onClick={() => setRange(r)}
                  >
                    {r} weeks
                  </button>
                ))}
              </div>
            </div>

            <section aria-labelledby="pet-report-weeks">
              <h3 id="pet-report-weeks" className="pet-report__title">
                Weekly spending
              </h3>
              <div className="pet-chart" aria-hidden="true">
                {weeks.map((w, i) => {
                  const over = w.budget !== null && w.total > w.budget;
                  return (
                    <div key={w.start.getTime()} className="pet-chart__col" data-current={w.current}>
                      <div className="pet-chart__plot">
                        {w.budget !== null && (
                          <span className="pet-chart__budget" style={{ bottom: `${(w.budget / scale) * 100}%` }} />
                        )}
                        <span
                          className="pet-chart__bar"
                          data-over={over}
                          style={{ height: `${(w.total / scale) * 100}%`, '--i': i } as React.CSSProperties}
                        />
                      </div>
                      <span className="pet-chart__label">{w.current ? 'Now' : dayMonth.format(w.start)}</span>
                      <span className="pet-chart__value">{w.total ? `$${Math.round(w.total)}` : '–'}</span>
                    </div>
                  );
                })}
              </div>
              <p className="pet-report__key">
                <span className="pet-key-item">
                  <span className="pet-key pet-key--bar" /> spent
                </span>{' '}
                <span className="pet-key-item">
                  <span className="pet-key pet-key--now" /> this week so far
                </span>{' '}
                <span className="pet-key-item">
                  <span className="pet-key pet-key--budget" /> budget that week
                </span>{' '}
                <span className="pet-key-item">
                  <span className="pet-key pet-key--over" /> over
                </span>
              </p>
              <table className="pet-sr-only">
                <caption>Weekly spending against each week's budget</caption>
                <thead>
                  <tr>
                    <th scope="col">Week of</th>
                    <th scope="col">Spent</th>
                    <th scope="col">Budget</th>
                  </tr>
                </thead>
                <tbody>
                  {weeks.map((w) => (
                    <tr key={w.start.getTime()}>
                      <th scope="row">{w.current ? `${dayMonth.format(w.start)} (this week)` : dayMonth.format(w.start)}</th>
                      <td>{formatMoneyExact(w.total)}</td>
                      <td>{w.budget === null ? 'No budget set' : formatMoney(w.budget)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section aria-labelledby="pet-report-cats">
              <h3 id="pet-report-cats" className="pet-report__title">
                Where it went
              </h3>
              <ul className="pet-cats">
                {categories.map((c, rank) => (
                  <li key={c.category}>
                    <span className="pet-cats__name">{c.category}</span>
                    <span className="pet-cats__track" aria-hidden="true">
                      <span className="pet-cats__fill" style={{ width: `${c.share * 100}%`, opacity: densityFor(rank) }} />
                    </span>
                    <span className="pet-cats__value">
                      {formatMoneyExact(c.total)} <span className="pet-cats__share">{Math.round(c.share * 100)}%</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section aria-labelledby="pet-report-days">
              <h3 id="pet-report-days" className="pet-report__title">
                Average by weekday
              </h3>
              <ul className="pet-days">
                {weekdays.map((v, i) => (
                  <li key={WEEKDAYS[i]} aria-label={`${WEEKDAYS[i]}: ${formatMoneyExact(v)} on average`}>
                    <span className="pet-days__plot" aria-hidden="true">
                      <span className="pet-days__bar" style={{ height: `${(v / dayScale) * 100}%` }} />
                    </span>
                    <span className="pet-days__label" aria-hidden="true">
                      {WEEKDAYS[i]}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      </section>

      <div className="pet-device__side">
        <section className="pet-strip" aria-labelledby="pet-summary-title">
          <div className="pet-report__say">
            <Bunny mood={moodFor(stats.state)} />
            <h2 id="pet-summary-title">In short</h2>
          </div>
          <div className="pet-report__lines">
            {sentences.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export default Analytics;
