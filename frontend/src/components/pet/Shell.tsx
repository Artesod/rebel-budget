import React, { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { bunnyArt } from '../Mascot';
import { moodFor } from '../../lib/petStats';
import PixelIcon from './PixelIcon';
import { usePetUI } from './PetUIContext';
import { usePetData } from './usePetData';

export const TopBar: React.FC = () => {
  const { logout } = useAuth();
  const { stats } = usePetData();
  const location = useLocation();
  const onHome = location.pathname === '/';

  const { openLog } = usePetUI();
  const navigate = useNavigate();

  return (
    <header className="pet-topbar">
      <button
        type="button"
        className="pet-skip"
        onClick={() => {
          if (!onHome) navigate('/');
          openLog();
        }}
      >
        Skip to logging an expense
      </button>
      <Link to="/" className="pet-wordmark" aria-label="Rebel Budget home">
        Rebel Budget
      </Link>
      {!onHome && stats.state && (
        <Link to="/" className="pet-chip" aria-label={`Budget mood: ${stats.state}. Go home.`}>
          <img src={bunnyArt(moodFor(stats.state))} alt="" />
          <span className="pet-chip__word">{stats.state}</span>
        </Link>
      )}
      <span className="pet-topbar__spacer" />
      <button type="button" className="pet-textbutton" onClick={() => logout()}>
        Log out
      </button>
    </header>
  );
};

export const ButtonDeck: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { isLogging, openLog, isChatOpen, openChat } = usePetUI();

  // LOG and TALK are modes of the home LCD
  const logPressed = () => {
    if (location.pathname !== '/') navigate('/');
    openLog();
  };
  const talkPressed = () => {
    if (location.pathname !== '/') navigate('/');
    openChat();
  };

  // L opens log mode from anywhere, unless the user is typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'l' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))) return;
      e.preventDefault();
      logPressed();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const current = (path: string) => (location.pathname === path && !isLogging && !isChatOpen ? 'page' : undefined);

  return (
    <nav className="pet-deck" aria-label="Main">
      <Link to="/expenses" className="pet-hw" aria-current={current('/expenses')}>
        <span className="pet-hw__cap">
          <PixelIcon name="list" pixel={3} />
        </span>
        Expenses
      </Link>
      <button
        id="pet-log-button"
        type="button"
        className="pet-hw pet-hw--primary"
        aria-pressed={isLogging}
        aria-keyshortcuts="L"
        title="Log an expense (L)"
        onClick={logPressed}
      >
        <span className="pet-hw__cap">
          <PixelIcon name="plus" pixel={4} />
        </span>
        Log
      </button>
      <Link to="/analytics" className="pet-hw" aria-current={current('/analytics')}>
        <span className="pet-hw__cap">
          <PixelIcon name="bars" pixel={3} />
        </span>
        Stats
      </Link>
      <button id="pet-talk-button" type="button" className="pet-hw" aria-pressed={isChatOpen} onClick={talkPressed}>
        <span className="pet-hw__cap">
          <PixelIcon name="talk" pixel={3} />
        </span>
        Talk
      </button>
    </nav>
  );
};
