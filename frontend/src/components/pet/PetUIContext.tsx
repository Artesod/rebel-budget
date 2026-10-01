import React, { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { BudgetState } from '../../lib/petStats';

export interface ChatLine {
  id: string;
  fromUser: boolean;
  text: string;
  failed?: boolean;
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
  /** Talk history survives closing the screen for the rest of the session. */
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
  const [chatLines, setChatLines] = useState<ChatLine[]>([]);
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
    [isLogging, openLog, closeLog, isChatOpen, openChat, closeChat, chatLines, feed, booting]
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
