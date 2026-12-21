import React, { useEffect, useRef, useState } from 'react';
import { useQueryClient } from 'react-query';
import { aiAPI, expenseAPI } from '../../services/api';
import Bunny from './Bunny';
import ThoughtBubble from './ThoughtBubble';
import { moodFor, PetStats } from '../../lib/petStats';
import { formatMoney } from '../../lib/money';
import { historyFor, localIsoString } from '../../lib/chatHistory';
import { ChatLine, DraftStatus, usePetUI } from './PetUIContext';
import { PET_EXPENSES_KEY } from './usePetData';
import { ExpenseDraft } from '../../types/ai';

const suggestionsFor = (stats: PetStats): string[] => {
  const asks: string[] = [];
  if (stats.state === 'strained' || stats.state === 'broke') asks.push('How do I get back on track this week?');
  else if (stats.budget !== null) asks.push(`Is ${formatMoney(stats.budget)} a good weekly budget for me?`);
  asks.push('Where does most of my money go?');
  asks.push('Give me one tip for this week');
  return asks.slice(0, 3);
};

const draftDay = (draft: ExpenseDraft): string => {
  const when = new Date(draft.date);
  if (Number.isNaN(when.getTime())) return draft.date;
  if (localIsoString(when).slice(0, 10) === localIsoString().slice(0, 10)) return 'Today';
  return when.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};

const DRAFT_DONE_TEXT: Partial<Record<DraftStatus, string>> = {
  saved: 'Saved.',
  cancelled: 'Cancelled. Nothing was logged.',
  replaced: 'Replaced by the card below. Nothing was logged.',
};

/** An expense the assistant prepared. Nothing is saved until the user presses Save. */
const DraftCard: React.FC<{
  line: ChatLine;
  onSave: (line: ChatLine) => void;
  onCancel: (line: ChatLine) => void;
}> = ({ line, onSave, onCancel }) => {
  const draft = line.draft!;
  const status = line.draftStatus ?? 'open';
  const labelId = `${line.id}-draft`;
  return (
    <div className="pet-draft" role="group" aria-labelledby={labelId}>
      <p id={labelId} className="pet-draft__title">
        New expense
      </p>
      <dl className="pet-draft__rows">
        <dt>Amount</dt>
        <dd>{formatMoney(draft.amount)}</dd>
        <dt>For</dt>
        <dd>{draft.description}</dd>
        <dt>Category</dt>
        <dd>{draft.category}</dd>
        <dt>Date</dt>
        <dd>{draftDay(draft)}</dd>
      </dl>
      {status === 'open' || status === 'saving' || status === 'failed' ? (
        <>
          {status === 'failed' && (
            <p className="pet-draft__note" role="alert">
              Couldn't save this expense, so nothing was logged. Press Save to try again.
            </p>
          )}
          <div className="pet-actions">
            <button
              type="button"
              className="pet-lcdbutton pet-lcdbutton--small"
              onClick={() => onSave(line)}
              disabled={status === 'saving'}
            >
              {status === 'saving' ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              className="pet-lcdbutton pet-lcdbutton--quiet pet-lcdbutton--small"
              onClick={() => onCancel(line)}
              disabled={status === 'saving'}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <p className="pet-draft__note">{DRAFT_DONE_TEXT[status]}</p>
      )}
    </div>
  );
};

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const TalkMode: React.FC<{ stats: PetStats }> = ({ stats }) => {
  const { closeChat, chatLines, setChatLines } = usePetUI();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [chatLines, waiting]);

  const close = () => {
    closeChat();
    requestAnimationFrame(() => document.getElementById('pet-talk-button')?.focus());
  };

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || waiting) return;
    // Earlier messages, so answers like "it was $12" make sense to the assistant.
    const history = historyFor(chatLines);
    setChatLines((lines) => [...lines, { id: newId(), fromUser: true, text }]);
    setDraft('');
    setWaiting(true);
    try {
      const reply = await aiAPI.chat({ message: text, history, client_now: localIsoString() });
      const expenseDraft = reply.expense_draft ?? undefined;
      setChatLines((lines) => [
        // A new card replaces any card still waiting, so only one can be saved.
        ...(expenseDraft
          ? lines.map((line) =>
              line.draftStatus === 'open' || line.draftStatus === 'failed' ? { ...line, draftStatus: 'replaced' as const } : line
            )
          : lines),
        {
          id: newId(),
          fromUser: false,
          text: reply.response,
          ...(expenseDraft && { draft: expenseDraft, draftStatus: 'open' as const }),
        },
      ]);
    } catch {
      setChatLines((lines) => [
        ...lines,
        {
          id: newId(),
          fromUser: false,
          failed: true,
          text: "I couldn't reach the chat service, so I have no answer yet. Your question is still above; send it again when you're ready.",
        },
      ]);
    } finally {
      setWaiting(false);
      inputRef.current?.focus();
    }
  };

  const setDraftStatus = (id: string, draftStatus: DraftStatus) =>
    setChatLines((lines) => lines.map((line) => (line.id === id ? { ...line, draftStatus } : line)));

  const saveDraft = async (line: ChatLine) => {
    if (!line.draft || line.draftStatus === 'saving' || line.draftStatus === 'saved') return;
    setDraftStatus(line.id, 'saving');
    try {
      const { amount, description, category, date } = line.draft;
      await expenseAPI.createExpense({ amount, description, category, date });
      setDraftStatus(line.id, 'saved');
      // Refresh the budget, stats, and expense list with the new expense.
      queryClient.invalidateQueries(PET_EXPENSES_KEY);
    } catch {
      setDraftStatus(line.id, 'failed');
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    ask(draft);
  };

  const lastQuestion = [...chatLines].reverse().find((line: ChatLine) => line.fromUser)?.text;
  const lastFailed = chatLines.length > 0 && chatLines[chatLines.length - 1].failed;

  return (
    <div className="pet-screen pet-screen--talk" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="pet-talk-head">
        <span className="pet-talk-bunny">
          <Bunny mood={waiting ? 'thinking' : moodFor(stats.state)} />
          {waiting && <ThoughtBubble />}
        </span>
        <h2 id="pet-talk-title">Talk to me</h2>
        <button type="button" className="pet-lcdbutton pet-lcdbutton--quiet pet-lcdbutton--small" onClick={close}>
          Close
        </button>
      </div>

      <div ref={logRef} className="pet-talk-log" role="log" aria-live="polite" aria-labelledby="pet-talk-title" tabIndex={0}>
        {chatLines.length === 0 && (
          <p className="pet-talk-line">
            Ask me anything about your spending, or tell me about an expense and I'll get it ready for you to save.
          </p>
        )}
        {chatLines.map((line) => (
          <React.Fragment key={line.id}>
            <p className={`pet-talk-line${line.fromUser ? ' pet-talk-line--you' : ''}`}>
              <span className="pet-sr-only">{line.fromUser ? 'You: ' : 'Bunny: '}</span>
              {line.text}
            </p>
            {line.draft && (
              <DraftCard line={line} onSave={saveDraft} onCancel={(l) => setDraftStatus(l.id, 'cancelled')} />
            )}
          </React.Fragment>
        ))}
        {waiting && (
          <p className="pet-talk-line pet-talk-thinking">
            Thinking<span aria-hidden="true" className="pet-dots" />
          </p>
        )}
      </div>

      {lastFailed && lastQuestion ? (
        <div className="pet-actions">
          <button type="button" className="pet-lcdbutton pet-lcdbutton--small" onClick={() => ask(lastQuestion)} disabled={waiting}>
            Send again
          </button>
        </div>
      ) : (
        chatLines.length === 0 && (
          <div className="pet-talk-asks" aria-label="Suggested questions">
            {suggestionsFor(stats).map((s) => (
              <button key={s} type="button" className="pet-lcdbutton pet-lcdbutton--quiet pet-lcdbutton--small" onClick={() => ask(s)}>
                {s}
              </button>
            ))}
          </div>
        )
      )}

      <form className="pet-talk-form" onSubmit={submit}>
        <label htmlFor="pet-talk-input" className="pet-sr-only">
          Your question
        </label>
        <textarea
          ref={inputRef}
          id="pet-talk-input"
          className="pet-input pet-talk-input"
          rows={2}
          maxLength={500}
          placeholder="Ask about your money, or log an expense…"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              ask(draft);
            }
          }}
        />
        <button type="submit" className="pet-lcdbutton" disabled={!draft.trim() || waiting}>
          Send
        </button>
      </form>
    </div>
  );
};

export default TalkMode;
