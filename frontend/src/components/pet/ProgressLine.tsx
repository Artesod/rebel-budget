import React from 'react';
import { Link } from 'react-router-dom';
import { PetStats, XP_PER_LEVEL, XP_SEGMENTS, xpFill } from '../../lib/petStats';
import PixelIcon from './PixelIcon';
import { Feed } from './PetUIContext';

const streakWords = (streak: number) => (streak === 0 ? 'no streak' : `${streak} day streak`);

/** Phone home's one-line level readout; the full strip lives on Stats. */
const ProgressLine: React.FC<{ stats: PetStats; feed: Feed | null }> = ({ stats, feed }) => {
  const { lit, litBefore } = xpFill(stats.xpIntoLevel, stats.level, feed ? { xp: feed.prevXp, level: feed.prevLevel } : null);
  const label = `Level ${stats.level}, ${stats.xpIntoLevel} of ${XP_PER_LEVEL} XP, ${streakWords(stats.streak)}. Open stats.`;

  return (
    <Link to="/analytics" className="pet-progressline" aria-label={label}>
      <PixelIcon name="star" pixel={3} />
      <span className="pet-progressline__level">Lv {stats.level}</span>
      <span className="pet-segments pet-progressline__xp" aria-hidden="true">
        {Array.from({ length: XP_SEGMENTS }, (_, i) => (
          <span
            key={`${feed?.at ?? 0}-${i}`}
            className="pet-seg"
            style={{ '--i': i } as React.CSSProperties}
            data-on={i < lit}
            data-earned={i < lit && i >= litBefore}
          />
        ))}
      </span>
      <span className="pet-progressline__streak">
        <PixelIcon name="flame" pixel={3} />
        {stats.streak}
      </span>
    </Link>
  );
};

export default ProgressLine;
