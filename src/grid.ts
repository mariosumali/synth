import { S } from './state';
import type { Note } from './types';

export interface GridState {
  cols: number;
  rows: number;
  /** RGB energy per cell, cleared and re-accumulated every frame. */
  field: Float32Array;
  /** Per-cell size wobble for the resting dots, centred on 0.85. */
  jitter: Float32Array;
  /** Per-cell rendered offset in px — notes shoulder their neighbours aside. */
  dx: Float32Array;
  dy: Float32Array;
  /** Spring velocities and per-frame target for those offsets. */
  dvx: Float32Array;
  dvy: Float32Array;
  tx: Float32Array;
  ty: Float32Array;
  notes: Map<string, Note>;
}

export const keyOf = (c: number, r: number): string => `${c}:${r}`;

export const parseKey = (k: string): [number, number] => {
  const i = k.indexOf(':');
  return [Number(k.slice(0, i)), Number(k.slice(i + 1))];
};

export const grid: GridState = {
  cols: 1,
  rows: 1,
  field: new Float32Array(3),
  jitter: new Float32Array(1),
  dx: new Float32Array(1),
  dy: new Float32Array(1),
  dvx: new Float32Array(1),
  dvy: new Float32Array(1),
  tx: new Float32Array(1),
  ty: new Float32Array(1),
  notes: new Map(),
};

export function rebuildGrid(): void {
  grid.cols = Math.max(1, Math.round(S.cols));
  grid.rows = Math.max(1, Math.round(S.rows));
  const n = grid.cols * grid.rows;
  grid.field = new Float32Array(n * 3);
  grid.jitter = new Float32Array(n);
  grid.dx = new Float32Array(n);
  grid.dy = new Float32Array(n);
  grid.dvx = new Float32Array(n);
  grid.dvy = new Float32Array(n);
  grid.tx = new Float32Array(n);
  grid.ty = new Float32Array(n);
  for (let i = 0; i < grid.jitter.length; i++) grid.jitter[i] = 0.55 + Math.random() * 0.6;
  for (const k of [...grid.notes.keys()]) {
    const [c, r] = parseKey(k);
    if (c >= grid.cols || r >= grid.rows) grid.notes.delete(k);
  }
}

rebuildGrid();
