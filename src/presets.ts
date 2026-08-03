import { audio } from './audio/engine';
import { DEFAULTS, S } from './state';
import type { MachineParams, Settings } from './types';
import { refresh } from './ui/bus';

/**
 * A vibe is a curated sound world: tempo, scale, machine voicings, space and
 * palette in one tap. Notes, grid size and master level are never touched, so
 * switching vibes re-costumes what you painted instead of destroying it.
 * Patches apply on top of factory defaults, so every vibe sounds the same
 * every time — and the empty patch is the factory itself.
 */
export interface Vibe {
  name: string;
  s: Partial<Settings>;
  mach?: Partial<MachineParams>[];
}

/** The settings a vibe owns; reset to defaults before each patch. */
const VIBE_KEYS: (keyof Settings)[] = [
  'bpm', 'div', 'swing', 'root', 'scale', 'prob', 'ratchet', 'humanize', 'velspread',
  'revSize', 'revMix', 'dlyDiv', 'dlyFb', 'dlyMix', 'drive',
  'palette', 'halo', 'trails', 'rspeed', 'shimmer',
];

export const VIBES: Vibe[] = [
  { name: 'CALM', s: {} }, // the factory patch — cycling always leads back home

  {
    name: 'DRIFT',
    s: {
      bpm: 84, div: 1, swing: 6, root: 0, scale: 1, prob: 85, ratchet: 0, humanize: 14, velspread: 40,
      revSize: 6, revMix: 0.75, dlyDiv: 4, dlyFb: 0.55, dlyMix: 0.4, drive: 0.04,
      palette: 3, halo: 0.9, trails: 0.4, rspeed: 1.8, shimmer: 0.3,
    },
    mach: [
      { level: 0.7, atk: 0.006, len: 0.9, tone: 0.42, edge: 0.1, detune: 8, spread: 0.6, rev: 0.65, dly: 0.4, bounce: 2, bgap: 0.14 },
      { level: 0.5, atk: 0.01, len: 3.2, tone: 0.3, edge: 0.06, spread: 0.8, rev: 0.8, dly: 0.45, bounce: 1, bgap: 0.2 },
      { level: 0.7, atk: 0.012, len: 1.1, tone: 0.3, edge: 0.12, rev: 0.25, dly: 0.1 },
      { level: 0.35, len: 0.5, tone: 0.6, edge: 0.35, rev: 0.7, dly: 0.5, bounce: 3, bgap: 0.12 },
      { level: 0.6, len: 1.8, tone: 0.45, edge: 0.3, rev: 0.6, dly: 0.35, bounce: 1, bgap: 0.16 },
      { level: 0.55, atk: 0.15, len: 3.5, tone: 0.4, edge: 0.25, rev: 0.85, dly: 0.4 },
    ],
  },

  {
    name: 'BOUNCE',
    s: {
      bpm: 112, div: 1, swing: 22, root: 2, scale: 2, prob: 92, ratchet: 12, humanize: 6, velspread: 30,
      revSize: 2.5, revMix: 0.42, dlyDiv: 1, dlyFb: 0.5, dlyMix: 0.36, drive: 0.12,
      palette: 1, rspeed: 3.5, trails: 0.2, shimmer: 0.15,
    },
    mach: [
      { level: 0.85, len: 0.45, tone: 0.62, edge: 0.25, rev: 0.4, dly: 0.35, bounce: 5, bgap: 0.13, bratio: 0.68, bdecay: 0.62 },
      { level: 0.4, len: 1.6, tone: 0.45, edge: 0.18, rev: 0.55, dly: 0.4, bounce: 3, bgap: 0.12, bratio: 0.66, bdecay: 0.58 },
      { level: 0.9, len: 0.5, tone: 0.42, edge: 0.3, rev: 0.12, dly: 0.1, bounce: 2, bgap: 0.1 },
      { level: 0.45, len: 0.2, tone: 0.55, edge: 0.5, rev: 0.5, dly: 0.45, bounce: 6, bgap: 0.09, bratio: 0.7, bdecay: 0.6 },
      { level: 0.8, len: 0.9, tone: 0.7, edge: 0.7, rev: 0.35, dly: 0.3, bounce: 4, bgap: 0.12, bratio: 0.66, bdecay: 0.58 },
      { level: 0.4, atk: 0.04, len: 1.2, tone: 0.7, edge: 0.1, rev: 0.5, dly: 0.3 },
    ],
  },

  {
    name: 'PULSE',
    s: {
      bpm: 128, div: 3, swing: 4, root: 5, scale: 4, prob: 96, ratchet: 18, humanize: 3, velspread: 25,
      revSize: 1.8, revMix: 0.3, dlyDiv: 0, dlyFb: 0.35, dlyMix: 0.24, drive: 0.22,
      palette: 2, halo: 0.5, trails: 0.15, rspeed: 5, shimmer: 0.08,
    },
    mach: [
      { level: 0.8, atk: 0.002, len: 0.28, tone: 0.7, edge: 0.35, detune: 10, rev: 0.3, dly: 0.28, bounce: 2, bgap: 0.08, bratio: 0.55 },
      { level: 0.35, len: 1.2, tone: 0.5, edge: 0.25, rev: 0.5, dly: 0.3, bounce: 1 },
      { level: 0.95, atk: 0.004, len: 0.35, tone: 0.5, edge: 0.4, rev: 0.08, dly: 0.05 },
      { level: 0.5, len: 0.15, tone: 0.45, edge: 0.6, rev: 0.4, dly: 0.35, bounce: 3, bgap: 0.06 },
      { level: 0.8, len: 0.5, tone: 0.8, edge: 0.8, rev: 0.25, dly: 0.2, bounce: 1, bgap: 0.08 },
      { level: 0.45, atk: 0.01, len: 0.5, tone: 0.75, edge: 0.05, rev: 0.35, dly: 0.25 },
    ],
  },

  {
    name: 'HAZE',
    s: {
      bpm: 72, div: 2, swing: 0, root: 7, scale: 3, prob: 78, ratchet: 4, humanize: 20, velspread: 45,
      revSize: 8, revMix: 0.95, dlyDiv: 3, dlyFb: 0.62, dlyMix: 0.5, drive: 0.02,
      palette: 4, halo: 1.1, trails: 0.5, rspeed: 1.4, shimmer: 0.35,
    },
    mach: [
      { level: 0.6, atk: 0.02, len: 1.4, tone: 0.35, edge: 0.08, detune: 12, spread: 0.7, rev: 0.8, dly: 0.5, bounce: 1, bgap: 0.2, bdecay: 0.45 },
      { level: 0.55, atk: 0.015, len: 4, tone: 0.28, edge: 0.05, spread: 0.85, rev: 0.9, dly: 0.55, bounce: 1, bgap: 0.25 },
      { level: 0.65, atk: 0.02, len: 1.8, tone: 0.26, edge: 0.08, rev: 0.3, dly: 0.15 },
      { level: 0.3, len: 0.8, tone: 0.7, edge: 0.3, spread: 0.9, rev: 0.85, dly: 0.6, bounce: 2, bgap: 0.18, bratio: 0.55 },
      { level: 0.5, atk: 0.01, len: 2.2, tone: 0.35, edge: 0.25, rev: 0.8, dly: 0.5, bounce: 1, bgap: 0.2 },
      { level: 0.6, atk: 0.25, len: 5, tone: 0.35, edge: 0.35, spread: 0.85, rev: 0.95, dly: 0.5 },
    ],
  },
];

export function applyVibe(i: number): void {
  const idx = ((i % VIBES.length) + VIBES.length) % VIBES.length;
  const v = VIBES[idx];

  const s = S as unknown as Record<string, unknown>;
  const d = DEFAULTS as unknown as Record<string, unknown>;
  for (const k of VIBE_KEYS) s[k] = d[k];
  Object.assign(S, v.s);
  S.mach.forEach((m, mi) => Object.assign(m, DEFAULTS.mach[mi], v.mach?.[mi]));
  S.vibe = idx;

  const e = audio();
  if (e) {
    e.syncDelay();
    e.setReverbMix(S.revMix);
    e.setDelayMix(S.dlyMix);
    e.setDelayFeedback(S.dlyFb);
    e.setDrive();
    e.rebuildImpulse();
  }
  refresh();
}

export const cycleVibe = (): void => applyVibe(S.vibe + 1);
