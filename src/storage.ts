import { grid, rebuildGrid } from './grid';
import { S } from './state';
import type { Note } from './types';

const KEY = 'synth.v2';

export function load(): void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return;
  }
  if (!raw) return;
  try {
    const data = JSON.parse(raw) as { s?: Record<string, unknown>; notes?: unknown };
    const src = data.s ?? {};
    const dst = S as unknown as Record<string, unknown>;
    for (const k of Object.keys(dst)) {
      if (k !== 'mach' && k in src && typeof src[k] === typeof dst[k]) dst[k] = src[k];
    }
    const mach = src['mach'];
    if (Array.isArray(mach)) {
      mach.forEach((m, i) => {
        const target = S.mach[i];
        if (target && m && typeof m === 'object') Object.assign(target, m);
      });
    }
    rebuildGrid();
    if (Array.isArray(data.notes)) {
      for (const entry of data.notes as [string, Note][]) {
        if (!Array.isArray(entry)) continue;
        const [k, n] = entry;
        if (typeof k === 'string' && n && typeof n.m === 'number') {
          grid.notes.set(k, { m: n.m, mass: n.mass ?? 1, seed: n.seed ?? Math.random() });
        }
      }
    }
  } catch {
    // corrupt save — start fresh
  }
}

export function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ s: S, notes: [...grid.notes] }));
  } catch {
    // quota or private mode — session just won't persist
  }
}
