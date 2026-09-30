import React, { useEffect, useRef, useState } from 'react';
import { aiAPI } from '../../services/api';
import { bunnyArt } from '../Mascot';
import { moodFor, PetStats } from '../../lib/petStats';
import { formatMoney } from '../../lib/money';
import { ChatLine, usePetUI } from './PetUIContext';

const suggestionsFor = (stats: PetStats): string[] => {
  const asks: string[] = [];
  if (stats.state === 'strained' || stats.state === 'broke') asks.push('How do I get back on track this week?');
  else if (stats.budget !== null) asks.push(`Is ${formatMoney(stats.budget)} a good weekly budget for me?`);
  asks.push('Where does most of my money go?');
  asks.push('Give me one tip for this week');
  return asks.slice(0, 3);
};

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const TalkMode: React.FC<{ stats: PetStats }> = ({ stats }) => {
  const { closeChat, chatLines, setChatLines } = usePetUI();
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
    setChatLines((lines) => [...lines, { id: newId(), fromUser: true, text }]);
    setDraft('');
    setWaiting(true);
    try {
      const reply = await aiAPI.chat({ message: text });
      setChatLines((lines) => [...lines, { id: newId(), fromUser: false, text: reply.response }]);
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

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    ask(draft);
  };

  const lastQuestion = [...chatLines].reverse().find((line: ChatLine) => line.fromUser)?.text;
  const lastFailed = chatLines.length > 0 && chatLines[chatLines.length - 1].failed;

  return (
    <div className="pet-screen pet-screen--talk" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <div className="pet-talk-head">
        <img src={bunnyArt(moodFor(stats.state))} alt="" />
        <h2 id="pet-talk-title">Talk to me</h2>
        <button type="button" className="pet-lcdbutton pet-lcdbutton--quiet pet-lcdbutton--small" onClick={close}>
          Close
        </button>
      </div>

      <div ref={logRef} className="pet-talk-log" role="log" aria-live="polite" aria-labelledby="pet-talk-title" tabIndex={0}>
        {chatLines.length === 0 && (
          <p className="pet-talk-line">
            Ask me anything about your spending. I can see what you've logged, so questions about this week work best.
          </p>
        )}
        {chatLines.map((line) => (
          <p key={line.id} className={`pet-talk-line${line.fromUser ? ' pet-talk-line--you' : ''}`}>
            <span className="pet-sr-only">{line.fromUser ? 'You: ' : 'Bunny: '}</span>
            {line.text}
          </p>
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
          placeholder="Ask about your money…"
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
