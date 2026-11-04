import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { BudgetState } from '../../lib/petStats';
import { loadChat, saveChat } from '../../lib/chatStorage';
import { useAuth } from '../../contexts/AuthContext';
import { ExpenseDraft } from '../../types/ai';

/** open: waiting for Save or Cancel. replaced: a newer card from the assistant took its place. */
export type DraftStatus = 'open' | 'saving' | 'saved' | 'cancelled' | 'replaced' | 'failed';

export interface ChatLine {
  id: string;
  fromUser: boolean;
  text: string;
  failed?: boolean;
  /** An expense the assistant prepared, shown as a card with Save and Cancel. */
  draft?: ExpenseDraft;
  draftStatus?: DraftStatus;
}

/** The expense just logged, and the numbers from before it, for the save reaction and undo. */
export interface Feed {
  expenseId: number;
  amount: number;
  description: string;
  prevXp: number;
  prevLevel: number;
  prevRemaining: number | null;
  prevState: BudgetState | null;
  at: number;
}

interface PetUIContextType {
  isLogging: boolean;
  openLog: () => void;
  closeLog: () => void;
  isChatOpen: boolean;
  openChat: () => void;
  closeChat: () => void;
  /** Talk history for the signed-in user. Survives closing the screen and refreshing, until the tab closes or they log out. */
  chatLines: ChatLine[];
  setChatLines: React.Dispatch<React.SetStateAction<ChatLine[]>>;
  feed: Feed | null;
  setFeed: (feed: Feed | null) => void;
  /** Set by a sign-in or set-up in this tab; the device boots before the app shows. */
  booting: boolean;
  setBooting: (booting: boolean) => void;
}

const PetUIContext = createContext<PetUIContextType | undefined>(undefined);

export const PetUIProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isLogging, setIsLogging] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // Tagged with its owner, so one user's chat is never shown to the next one in this tab.
  const [chat, setChat] = useState<{ owner: number | null; lines: ChatLine[] }>(() => ({
    owner: userId,
    lines: loadChat(userId),
  }));

  useEffect(() => {
    setChat((current) => (current.owner === userId ? current : { owner: userId, lines: loadChat(userId) }));
  }, [userId]);

  useEffect(() => {
    saveChat(chat.owner, chat.lines);
  }, [chat]);

  const chatLines = useMemo(() => (chat.owner === userId ? chat.lines : []), [chat, userId]);
  const setChatLines = useCallback<React.Dispatch<React.SetStateAction<ChatLine[]>>>(
    (update) =>
      setChat((current) => ({
        owner: current.owner,
        lines: typeof update === 'function' ? update(current.lines) : update,
      })),
    []
  );
  const [feed, setFeed] = useState<Feed | null>(null);
  const [booting, setBooting] = useState(false);

  // The LCD shows one mode at a time.
  const openLog = useCallback(() => {
    setIsChatOpen(false);
    setIsLogging(true);
  }, []);
  const closeLog = useCallback(() => setIsLogging(false), []);
  const openChat = useCallback(() => {
    setIsLogging(false);
    setIsChatOpen(true);
  }, []);
  const closeChat = useCallback(() => setIsChatOpen(false), []);

  const value = useMemo(
    () => ({ isLogging, openLog, closeLog, isChatOpen, openChat, closeChat, chatLines, setChatLines, feed, setFeed, booting, setBooting }),
    [isLogging, openLog, closeLog, isChatOpen, openChat, closeChat, chatLines, setChatLines, feed, booting]
  );

  return <PetUIContext.Provider value={value}>{children}</PetUIContext.Provider>;
};

export const usePetUI = () => {
  const context = useContext(PetUIContext);
  if (context === undefined) {
    throw new Error('usePetUI must be used within a PetUIProvider');
  }
  return context;
};
