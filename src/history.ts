import { grid } from './grid';
import type { Note } from './types';
import { refresh } from './ui/bus';

type Snapshot = [string, Note][];

const stack: Snapshot[] = [];
const MAX = 50;

/** Deep copy of the note field, taken before a destructive edit. */
export const snapshot = (): Snapshot => [...grid.notes].map(([k, n]) => [k, { ...n }]);

export function push(snap: Snapshot = snapshot()): void {
  stack.push(snap);
  if (stack.length > MAX) stack.shift();
  refresh();
}

export const canUndo = (): boolean => stack.length > 0;

export function undo(): void {
  const snap = stack.pop();
  if (!snap) return;
  grid.notes.clear();
  for (const [k, n] of snap) grid.notes.set(k, n);
  refresh();
}
