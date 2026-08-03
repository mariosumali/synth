import { ROOTS, SCALES } from './constants';
import { grid } from './grid';
import { S } from './state';

export const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** Rows compress into ~2 octaves so the whole grid stays in a sweet register. */
const degreeOf = (rowFromTop: number): number => {
  const scale = SCALES[S.scale % SCALES.length][1];
  const rows = Math.max(2, grid.rows);
  const span = Math.round(scale.length * 2.2);
  return Math.round(((rows - 1 - rowFromTop) / (rows - 1)) * span);
};

/** Bottom row is the root; rows climb the scale. Row 0 is the top of the grid. */
export function rowToMidi(rowFromTop: number): number {
  const scale = SCALES[S.scale % SCALES.length][1];
  const degree = degreeOf(rowFromTop);
  const step = scale[degree % scale.length];
  const octaves = Math.floor(degree / scale.length);
  return 48 + S.root + (S.octave + octaves) * 12 + S.transpose + step;
}

/** Rows that land on the triad of the current scale — the safe, sweet notes. */
export function strongRow(rowFromTop: number): boolean {
  const scale = SCALES[S.scale % SCALES.length][1];
  const idx = degreeOf(rowFromTop) % scale.length;
  return scale.length === 5 ? idx === 0 || idx === 1 || idx === 3 : idx === 0 || idx === 2 || idx === 4;
}

export const keyLabel = (): string => `${ROOTS[S.root % ROOTS.length]} ${SCALES[S.scale % SCALES.length][0]}`;
