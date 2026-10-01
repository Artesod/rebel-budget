import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import Bunny from './Bunny';
import { BudgetState, moodFor } from '../../lib/petStats';
import SoloDevice from './SoloDevice';
import PixelIcon from './PixelIcon';
import PixelWord from './PixelWord';
import { BootChecklist, BootCoins } from './BootSide';
import { usePetData } from './usePetData';

type Phase = 'test' | 'sweep' | 'brand' | 'wake';

// Frame timings for the boot, in ms from the start.
const AT = { sweep: 1300, brand: 2400, wake: 3800 };
const HOLD_AFTER_GREETING = 1600;
const MAX_DATA_WAIT = 6000;
const SEGMENTS = 10;

const MOOD_LINE: Record<BudgetState, string> = {
  flush: "We're flush this week.",
  steady: "We're on track this week.",
  strained: "We're spending a little fast this week.",
  broke: "We're over budget this week.",
};

const partOfDay = (d = new Date()) => (d.getHours() < 12 ? 'Morning' : d.getHours() < 18 ? 'Afternoon' : 'Evening');

/**
 * Plays once after a sign-in in this tab: self-test, segment sweep, wordmark,
 * then the bunny wakes with a greeting built from the user's real data, which
 * loads while the boot runs. Any key or tap skips it.
 */
const BootScreen: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const { user } = useAuth();
  const { stats, expenses, isLoading } = usePetData();
  const reduced = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [phase, setPhase] = useState<Phase>(reduced.current ? 'wake' : 'test');
  const [waitedOut, setWaitedOut] = useState(false);
  const done = useRef(false);

  const finish = useRef(() => {
    if (done.current) return;
    done.current = true;
    onDone();
  });

  // Frames
  useEffect(() => {
    if (reduced.current) return;
    const timers = [
      setTimeout(() => setPhase('sweep'), AT.sweep),
      setTimeout(() => setPhase('brand'), AT.brand),
      setTimeout(() => setPhase('wake'), AT.wake),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  // Don't hold the user hostage to a slow network.
  useEffect(() => {
    const timer = setTimeout(() => setWaitedOut(true), MAX_DATA_WAIT);
    return () => clearTimeout(timer);
  }, []);

  const ready = phase === 'wake' && (!isLoading || waitedOut);

  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => finish.current(), HOLD_AFTER_GREETING);
    return () => clearTimeout(timer);
  }, [ready]);

  // Any key, click or tap skips the rest of the boot.
  useEffect(() => {
    const skip = () => finish.current();
    window.addEventListener('keydown', skip);
    window.addEventListener('pointerdown', skip);
    return () => {
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, []);

  const first = user?.full_name?.trim().split(' ')[0] || user?.email?.split('@')[0] || '';
  const greeting = `${partOfDay()}${first ? `, ${first}` : ''}!`;
  const moodLine = isLoading ? 'Counting this week…' : stats.state ? MOOD_LINE[stats.state] : "Let's set a weekly budget first.";

  let screen: React.ReactNode;
  if (phase === 'test' || phase === 'sweep') {
    screen = (
      <div className={`pet-screen pet-boot pet-boot--${phase}`}>
        <ul className="pet-states" aria-hidden="true">
          {(['battery3', 'battery2', 'battery1', 'battery0'] as const).map((icon) => (
            <li key={icon} data-lit="true">
              <PixelIcon name={icon} pixel={3} />
            </li>
          ))}
        </ul>
        <div className="pet-stage">
          <p className="pet-boot__test">88:88</p>
        </div>
        <div className="pet-segments" aria-hidden="true">
          {Array.from({ length: SEGMENTS }, (_, i) => (
            <span key={i} className="pet-seg pet-boot__seg" style={{ '--i': i } as React.CSSProperties} data-on="true" />
          ))}
        </div>
      </div>
    );
  } else if (phase === 'brand') {
    screen = (
      <div className="pet-screen pet-boot">
        <div className="pet-stage pet-boot__brand">
          <PixelWord text="Rebel" pixel={6} />
          <PixelWord text="Budget" pixel={6} />
        </div>
        {/* The same ten segments the sweep turned off light back up as the load bar. */}
        <div className="pet-segments" aria-hidden="true">
          {Array.from({ length: SEGMENTS }, (_, i) => (
            <span key={i} className="pet-seg pet-boot__load" style={{ '--i': i } as React.CSSProperties} data-on="true" />
          ))}
        </div>
      </div>
    );
  } else {
    screen = (
      <div className="pet-screen pet-boot">
        <div className="pet-boot__wake">
          <Bunny className="pet-bunny pet-boot__bunny" mood={moodFor(stats.state)} />
          <p className="pet-boot__greeting">{greeting}</p>
          <p className="pet-note">{moodLine}</p>
        </div>
      </div>
    );
  }

  return (
    <SoloDevice
      label="Starting up"
      // The self-test lights every panel of the device, not just the main glass.
      sideLit
      side={[<BootChecklist key="check" loading={isLoading} entries={expenses.length} budget={stats.budget} />, <BootCoins key="coins" />]}
      screen={
        <>
          <p className="pet-sr-only" role="status">
            {phase === 'wake' ? `${greeting} ${moodLine}` : 'Starting up.'}
          </p>
          {screen}
          <p className="pet-boot__skip" aria-hidden="true">
            Tap or press any key to skip
          </p>
        </>
      }
    />
  );
};

export default BootScreen;
