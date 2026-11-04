import type { ChatLine } from '../components/pet/PetUIContext';
import type { ChatHistoryMessage } from '../types/ai';

/** The backend accepts at most this many earlier messages per chat request. */
export const MAX_HISTORY_MESSAGES = 10;
/** The backend rejects history messages longer than this. */
export const MAX_HISTORY_MESSAGE_CHARS = 2000;

const pad = (n: number) => String(n).padStart(2, '0');

/** Local wall-clock time without a timezone, like 2026-11-03T18:40:05. */
export const localIsoString = (date: Date = new Date()): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
  `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

/** What the assistant needs to know about a card it drafted, in plain words. */
const draftNote = (line: ChatLine): string => {
  if (!line.draft) return '';
  const what = `$${line.draft.amount.toFixed(2)} ${line.draft.description}`;
  switch (line.draftStatus) {
    case 'saved':
      return `\n[The user pressed Save. ${what} is now logged.]`;
    case 'cancelled':
      return `\n[The user pressed Cancel. ${what} was not logged.]`;
    case 'replaced':
      return `\n[This card was replaced by a newer one. ${what} was not logged.]`;
    default:
      return `\n[Card for ${what} is waiting for the user to press Save or Cancel.]`;
  }
};

/** The conversation so far, in the shape the chat endpoint accepts. Failed replies are left out. */
export const historyFor = (lines: ChatLine[]): ChatHistoryMessage[] =>
  lines
    .filter((line) => !line.failed)
    .slice(-MAX_HISTORY_MESSAGES)
    .map((line) => ({
      role: line.fromUser ? ('user' as const) : ('assistant' as const),
      content: (line.text + draftNote(line)).slice(0, MAX_HISTORY_MESSAGE_CHARS),
    }))
    .filter((message) => message.content.trim().length > 0);
