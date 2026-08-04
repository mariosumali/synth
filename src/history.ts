import { grid } from './grid';
import type { Note } from './types';
import { refresh } from './ui/bus';

interface Snapshot {
  notes: [string, Note][];
  /** Extra teardown for edits that touch more than notes (key, tempo, grid). */
  restore?: () => void;
}

const stack: Snapshot[] = [];
const MAX = 50;

/** Deep copy of the note field, taken before a destructive edit. */
export const snapshot = (restore?: () => void): Snapshot => ({
  notes: [...grid.notes].map(([k, n]) => [k, { ...n }]),
  restore,
});

export function push(snap: Snapshot = snapshot()): void {
  stack.push(snap);
  if (stack.length > MAX) stack.shift();
  refresh();
}

export const canUndo = (): boolean => stack.length > 0;

export function undo(): void {
  const snap = stack.pop();
  if (!snap) return;
  // settings first, so notes land in a grid of the right size and key
  snap.restore?.();
  grid.notes.clear();
  for (const [k, n] of snap.notes) grid.notes.set(k, n);
  refresh();
}
