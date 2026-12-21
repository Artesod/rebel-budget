import React from 'react';

// A pixel thought bubble drawn on the LCD grid, like PixelIcon:
// '#' is an ink pixel, 'o' is bubble fill, '1' '2' '3' are the dots, which
// light up one after another (see .pet-thought in pet.css).
const BUBBLE = [
  '...##########...',
  '.##oooooooooo##.',
  '#oooooooooooooo#',
  '#oo11oo22oo33oo#',
  '#oo11oo22oo33oo#',
  '#oooooooooooooo#',
  '.##oooooooooo##.',
  '...##########...',
  '.##.............',
  '.##.............',
  '#...............',
];

const CELL_CLASS: Record<string, string> = {
  '#': 'pet-thought__ink',
  o: 'pet-thought__fill',
  '1': 'pet-thought__dot pet-thought__dot--1',
  '2': 'pet-thought__dot pet-thought__dot--2',
  '3': 'pet-thought__dot pet-thought__dot--3',
};

interface ThoughtBubbleProps {
  /** Size of one LCD pixel in CSS px. */
  pixel?: number;
  className?: string;
}

/** Decorative thought bubble shown beside the bunny while it is thinking. */
const ThoughtBubble: React.FC<ThoughtBubbleProps> = ({ pixel = 2, className }) => {
  const width = BUBBLE[0].length;
  const height = BUBBLE.length;
  return (
    <svg
      className={className ? `pet-thought ${className}` : 'pet-thought'}
      width={width * pixel}
      height={height * pixel}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {BUBBLE.flatMap((row, y) =>
        Array.from(row).map((cell, x) =>
          CELL_CLASS[cell] ? (
            <rect key={`${x}-${y}`} className={CELL_CLASS[cell]} x={x} y={y} width={1} height={1} />
          ) : null
        )
      )}
    </svg>
  );
};

export default ThoughtBubble;
