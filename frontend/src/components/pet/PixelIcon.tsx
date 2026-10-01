import React from 'react';

// Bitmaps drawn on the LCD pixel grid: '#' is a lit pixel.
const BITMAPS = {
  plus: [
    '...#...',
    '...#...',
    '...#...',
    '#######',
    '...#...',
    '...#...',
    '...#...',
  ],
  list: [
    '##.####',
    '.......',
    '##.####',
    '.......',
    '##.####',
    '.......',
    '##.####',
  ],
  bars: [
    '.....##',
    '.....##',
    '...####',
    '...####',
    '.######',
    '.######',
    '#######',
  ],
  talk: [
    '.#####.',
    '#.....#',
    '#.#.#.#',
    '#.....#',
    '.####.#',
    '.#.....',
    '#......',
  ],
  flame: [
    '...#...',
    '..##...',
    '..###..',
    '.#####.',
    '.##.##.',
    '.#...#.',
    '..###..',
  ],
  star: [
    '....#....',
    '....#....',
    '...###...',
    '#########',
    '.#######.',
    '..#####..',
    '..##.##..',
    '.##...##.',
    '.#.....#.',
  ],
  arrow: ['#..', '##.', '###', '##.', '#..'],
  back: ['..#', '.##', '###', '.##', '..#'],
  alert: ['##', '##', '##', '##', '..', '##'],
  caret: ['#####', '.###.', '..#..'],
  coin: [
    '..#####..',
    '.##...##.',
    '##..#..##',
    '##..#..##',
    '##..#..##',
    '##..#..##',
    '##..#..##',
    '.##...##.',
    '..#####..',
  ],
  zed: ['#####', '...#.', '..#..', '.#...', '#####'],
  sparkle: ['...#...', '...#...', '..###..', '#######', '..###..', '...#...', '...#...'],
  battery3: ['############.', '#.##.##.##.##', '#.##.##.##.##', '############.'],
  battery2: ['############.', '#.##.##....##', '#.##.##....##', '############.'],
  battery1: ['############.', '#.##.......##', '#.##.......##', '############.'],
  battery0: ['############.', '#..#....#..##', '#....##....##', '############.'],
} as const;

export type PixelIconName = keyof typeof BITMAPS;

interface PixelIconProps {
  name: PixelIconName;
  /** Size of one LCD pixel in CSS px. */
  pixel?: number;
  className?: string;
}

const PixelIcon: React.FC<PixelIconProps> = ({ name, pixel = 3, className }) => {
  const rows = BITMAPS[name];
  const width = rows[0].length;
  const height = rows.length;

  return (
    <svg
      className={className}
      width={width * pixel}
      height={height * pixel}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {rows.flatMap((row, y) =>
        Array.from(row).map((cell, x) =>
          cell === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} /> : null
        )
      )}
    </svg>
  );
};

export default PixelIcon;
