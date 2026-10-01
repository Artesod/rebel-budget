import React from 'react';
import PixelIcon from './PixelIcon';
import { formatMoney } from '../../lib/money';

const COINS = 12;

interface BootChecklistProps {
  loading: boolean;
  entries: number;
  budget: number | null;
}

/** Top side panel: a self-check that prints line by line as the main screen boots. */
export const BootChecklist: React.FC<BootChecklistProps> = ({ loading, entries, budget }) => {
  const lines: [string, string][] = [
    ['Segments', 'OK'],
    ['Backlight', 'OK'],
    ['Bunny', 'Found'],
    ['Ledger', loading ? '…' : `${entries} ${entries === 1 ? 'entry' : 'entries'}`],
    ['Budget', loading ? '…' : budget === null ? 'Not set' : `${formatMoney(budget)}/wk`],
  ];
  return (
    <div className="pet-bootside">
      <p className="pet-bootside__title">Self check</p>
      <ul className="pet-checklist">
        {lines.map(([label, value], i) => (
          <li key={label} style={{ '--l': i } as React.CSSProperties}>
            <span>{label}</span>
            <span className="pet-checklist__dots" aria-hidden="true" />
            <span>{value}</span>
          </li>
        ))}
      </ul>
      <span className="pet-cursor" aria-hidden="true" />
    </div>
  );
};

/** Bottom side panel: coins drop into a stack while the week loads, then READY. */
export const BootCoins: React.FC = () => (
  <div className="pet-bootside pet-bootside--coins">
    <p className="pet-bootside__title">Loading your week</p>
    <div className="pet-coins">
      {Array.from({ length: COINS }, (_, i) => (
        <span key={i} className="pet-coin" style={{ '--c': i } as React.CSSProperties}>
          <PixelIcon name="coin" pixel={4} />
        </span>
      ))}
    </div>
    <p className="pet-bootside__ready">Ready</p>
  </div>
);
