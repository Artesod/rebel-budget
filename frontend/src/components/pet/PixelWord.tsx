import React from 'react';

// 5x7 LCD letters, only the ones the device needs to print its own name.
const GLYPHS: Record<string, string[]> = {
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  G: ['.####', '#....', '#....', '#..##', '#...#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
};

/** A word drawn on the LCD pixel grid, one lit square per dot. */
const PixelWord: React.FC<{ text: string; pixel?: number; className?: string }> = ({ text, pixel = 6, className }) => {
  const letters = Array.from(text.toUpperCase()).filter((c) => GLYPHS[c]);
  const width = letters.length * 6 - 1;
  return (
    <svg
      className={className}
      width={width * pixel}
      height={7 * pixel}
      viewBox={`0 0 ${width} 7`}
      shapeRendering="crispEdges"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {letters.flatMap((c, li) =>
        GLYPHS[c].flatMap((row, y) =>
          Array.from(row).map((cell, x) =>
            cell === '#' ? <rect key={`${li}-${x}-${y}`} x={li * 6 + x} y={y} width={1} height={1} /> : null
          )
        )
      )}
    </svg>
  );
};

export default PixelWord;
