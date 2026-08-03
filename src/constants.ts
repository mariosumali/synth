import type { Palette } from './types';

export const REDUCED_MOTION =
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const PALETTES: Palette[] = [
  { name: 'MONO', c: [[232, 232, 232], [226, 208, 122], [196, 230, 186], [170, 172, 208], [232, 196, 176], [178, 214, 220]] },
  { name: 'NEON', c: [[79, 209, 255], [255, 79, 163], [255, 179, 71], [125, 255, 138], [168, 120, 255], [255, 238, 84]] },
  { name: 'EMBER', c: [[255, 122, 61], [255, 196, 87], [255, 74, 96], [255, 238, 200], [255, 168, 120], [255, 110, 180]] },
  { name: 'ICE', c: [[128, 200, 255], [178, 160, 255], [118, 255, 228], [222, 236, 255], [104, 144, 255], [186, 255, 214]] },
  { name: 'MOSS', c: [[142, 219, 119], [222, 240, 140], [84, 201, 172], [240, 255, 219], [110, 170, 90], [255, 240, 170]] },
];

export const ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const SCALES: [string, number[]][] = [
  ['MINOR PENT', [0, 3, 5, 7, 10]],
  ['MAJOR PENT', [0, 2, 4, 7, 9]],
  ['DORIAN', [0, 2, 3, 5, 7, 9, 10]],
  ['LYDIAN', [0, 2, 4, 6, 7, 9, 11]],
  ['MINOR', [0, 2, 3, 5, 7, 8, 10]],
  ['MAJOR', [0, 2, 4, 5, 7, 9, 11]],
  ['WHOLE', [0, 2, 4, 6, 8, 10]],
  ['CHROMATIC', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
];

/** [label, fraction of a beat one step lasts] */
export const DIVS: [string, number][] = [
  ['1/4', 1],
  ['1/8', 1 / 2],
  ['1/8T', 1 / 3],
  ['1/16', 1 / 4],
  ['1/16T', 1 / 6],
  ['1/32', 1 / 8],
];

export const DIRS = ['FWD', 'REV', 'PINGPONG', 'RANDOM'];

/** [label, fraction of a beat the delay line lags] */
export const DLYDIV: [string, number][] = [
  ['1/16', 1 / 4],
  ['1/8T', 1 / 3],
  ['1/8', 1 / 2],
  ['3/16', 3 / 4],
  ['1/4', 1],
];
