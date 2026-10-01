import React from 'react';
import { bunnyArt, MascotEmotion } from '../Mascot';

// Shared canvas of every mascot GIF (see scripts/normalize_mascot.py).
// The width/height attributes reserve the box before the GIF loads, and
// .pet-sprite locks the box to this ratio, so swapping moods never resizes
// the sprite, even if a GIF's own pixel size drifts.
export const BUNNY_WIDTH = 512;
export const BUNNY_HEIGHT = 501;

type BunnyProps = Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'width' | 'height'> & {
  mood: MascotEmotion;
};

const Bunny = ({ mood, className, alt = '', ...rest }: BunnyProps) => (
  <img
    {...rest}
    className={className ? `pet-sprite ${className}` : 'pet-sprite'}
    src={bunnyArt(mood)}
    width={BUNNY_WIDTH}
    height={BUNNY_HEIGHT}
    alt={alt}
  />
);

export default Bunny;
