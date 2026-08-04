import { audio } from '../audio/engine';
import { grid, keyOf, rebuildGrid } from '../grid';
import { push, snapshot } from '../history';
import { rowToMidi } from '../music';
import { resetPlayhead } from '../sequencer/scheduler';
import { S } from '../state';
import { refresh } from '../ui/bus';
import { clamp } from '../util/math';
import type { ClipAnalysis, ClipEvent } from './analyze';

/** Which machine repaints an event, by register and how it behaves in time. */
const classify = (e: ClipEvent): number => {
  if (e.percussive) return 3; // dust — a hit, not a note
  if (e.midi < 45) return 2; // bass — below roughly A2
  if (e.hold > 0.4) return 5; // vox — still there a second later
  if (e.sustain > 0.5) return 1; // bell — rings down
  return 0; // pluck — hits and dies
};

/**
 * Repaint the grid as the analysed clip: key, tempo and loop length come from
 * the clip, every event becomes a note, and the transport starts so the
 * recreation is heard immediately. One undo restores field and settings both.
 */
export function applyRecreation(a: ClipAnalysis): void {
  // undo must return the settings too — notes alone would land in the clip's
  // key and a possibly narrower grid, which silently prunes them
  const prev = {
    root: S.root, scale: S.scale, transpose: S.transpose, octave: S.octave,
    bpm: S.bpm, div: S.div, cols: S.cols, dir: S.dir,
    swing: S.swing, prob: S.prob, ratchet: S.ratchet, velspread: S.velspread,
    humanize: S.humanize, run: S.run,
  };
  push(snapshot(() => {
    Object.assign(S, prev);
    rebuildGrid();
    audio()?.syncDelay();
  }));

  S.root = a.key.root;
  S.scale = a.key.scale;
  S.transpose = 0;
  S.bpm = a.bpm;
  S.div = a.div;
  S.cols = a.cols;
  // faithful playback: forward, every note, no shuffle or surprise hits
  S.dir = 0;
  S.swing = 0;
  S.prob = 100;
  S.ratchet = 0;
  S.velspread = 10;
  S.humanize = 0;
  rebuildGrid();

  // centre the grid's register on the clip's, using the octave shift
  S.octave = 0;
  let mSum = 0;
  let eSum = 0;
  for (const e of a.events) {
    if (e.percussive) continue;
    mSum += e.midi * e.energy;
    eSum += e.energy;
  }
  const centre = (rowToMidi(0) + rowToMidi(grid.rows - 1)) / 2;
  if (eSum > 0) S.octave = clamp(Math.round((mSum / eSum - centre) / 12), -2, 2);

  const rowMidi: number[] = [];
  for (let r = 0; r < grid.rows; r++) rowMidi.push(rowToMidi(r));

  grid.notes.clear();
  // strongest first, so a kick sharing a column with the melody shifts to a
  // neighbouring row instead of silently deleting the melody note
  const ordered = [...a.events].sort((x, y) => y.energy - x.energy);
  for (const e of ordered) {
    const m = classify(e);
    // the machine's own octave shifts what a row sounds as — aim through it
    const target = e.midi - S.mach[m].oct * 12;
    // cost per row: nearest octave fold of the pitch, preferring staying put
    const cands: { r: number; cost: number }[] = [];
    for (let r = 0; r < rowMidi.length; r++) {
      let cost = Infinity;
      for (let k = -2; k <= 2; k++) {
        cost = Math.min(cost, Math.abs(rowMidi[r] - (target + k * 12)) + Math.abs(k) * 1.5);
      }
      cands.push({ r, cost });
    }
    cands.sort((x, y) => x.cost - y.cost);
    const mass = 0.5 + 0.8 * Math.min(1, e.energy);
    let placed = false;
    // take the truest FREE row, wandering at most a couple of scale rows
    for (const c of cands) {
      if (c.cost > cands[0].cost + 3) break;
      const cell = keyOf(e.col, c.r);
      if (!grid.notes.has(cell)) {
        grid.notes.set(cell, { m, mass, seed: Math.random() });
        placed = true;
        break;
      }
    }
    if (!placed) {
      const cell = keyOf(e.col, cands[0].r);
      const dup = grid.notes.get(cell);
      if (!dup || dup.mass < mass) grid.notes.set(cell, { m, mass, seed: Math.random() });
    }
  }

  audio()?.syncDelay();
  resetPlayhead(); // the recreation should be heard from its first note
  S.run = true; // the payoff — hear what the machines heard
  refresh();
}
