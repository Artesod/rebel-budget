import React, { ReactNode } from 'react';

interface SoloDeviceProps {
  screen: ReactNode;
  keys?: ReactNode;
  label: string;
  /** Glass without backlight: the device before sign-in. */
  asleep?: boolean;
  /** The side panels light up at the end of the boot, ready for the dashboard. */
  sideLit?: boolean;
  /** Content for the two side panels, top then bottom (desktop only). */
  side?: [ReactNode, ReactNode];
}

/**
 * The same device the app runs on, before the app exists: identical top bar,
 * shell, glass and deck positions, so signing in and booting feel like one
 * object waking up. The side panels stay blank until the dashboard fills them.
 */
const SoloDevice: React.FC<SoloDeviceProps> = ({ screen, keys, label, asleep = false, sideLit = false, side }) => (
  <div className={`pet-app${asleep ? ' pet-solo--asleep' : ''}`}>
    <header className="pet-topbar">
      <span className="pet-wordmark">Rebel Budget</span>
    </header>
    <main className="pet-main pet-main--home" aria-label={label}>
      <div className="pet-device">
        <section className="pet-bezel">
          <div className="pet-lcd">{screen}</div>
        </section>
        <div className="pet-device__side pet-solo__side" aria-hidden="true" data-lit={sideLit}>
          <div className="pet-strip pet-strip--blank pet-strip--blank-short">{side?.[0]}</div>
          <div className="pet-strip pet-strip--blank pet-strip--blank-tall">{side?.[1]}</div>
        </div>
      </div>
    </main>
    {keys && <div className="pet-deck pet-solo__deck">{keys}</div>}
  </div>
);

export default SoloDevice;
