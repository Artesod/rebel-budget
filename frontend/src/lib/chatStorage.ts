import type { ChatLine } from '../components/pet/PetUIContext';

/**
 * The Talk conversation is kept in sessionStorage, so it survives a refresh but
 * not closing the tab. Each user has their own key, and logging out clears them all.
 */
const KEY_PREFIX = 'rebel-budget:chat:';
/** Older lines are dropped; the assistant only ever reads the last 10. */
export const MAX_STORED_CHAT_LINES = 100;

const keyFor = (userId: number) => `${KEY_PREFIX}${userId}`;

const isChatLine = (value: unknown): value is ChatLine => {
  const line = value as ChatLine;
  return !!line && typeof line.id === 'string' && typeof line.text === 'string' && typeof line.fromUser === 'boolean';
};

export const loadChat = (userId: number | null): ChatLine[] => {
  if (userId === null) return [];
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(keyFor(userId)) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isChatLine).map((line) =>
      // A save cut off by the refresh never reported back, so offer Save again.
      line.draftStatus === 'saving' ? { ...line, draftStatus: 'open' as const } : line
    );
  } catch {
    return [];
  }
};

export const saveChat = (userId: number | null, lines: ChatLine[]): void => {
  if (userId === null) return;
  try {
    if (lines.length === 0) sessionStorage.removeItem(keyFor(userId));
    else sessionStorage.setItem(keyFor(userId), JSON.stringify(lines.slice(-MAX_STORED_CHAT_LINES)));
  } catch {
    // Storage full or blocked: the chat still works, it just won't survive a refresh.
  }
};

/** Removes every stored conversation in this tab. Called on logout. */
export const clearAllChats = (): void => {
  try {
    Object.keys(sessionStorage)
      .filter((key) => key.startsWith(KEY_PREFIX))
      .forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Storage blocked: nothing was stored.
  }
};
