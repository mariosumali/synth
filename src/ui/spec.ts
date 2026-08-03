import type { AudioEngine } from '../audio/engine';
import { audio, ensureAudio } from '../audio/engine';
import { DIRS, DIVS, DLYDIV, PALETTES, ROOTS, SCALES } from '../constants';
import { rebuildGrid } from '../grid';
import { editedMachine, S } from '../state';
import type { SettingGroup } from '../types';
import { pct, pct2, signed } from '../util/math';
import { refresh } from './bus';

const M = editedMachine;
/** FX params can be moved before the first gesture, when no graph exists
 *  yet; the value is stored either way and applied on start. */
const withEngine = (fn: (e: AudioEngine) => void): void => {
  const e = audio();
  if (e) fn(e);
};

/** The panel is generated from this — adding a control is one line here. */
export const SPEC: SettingGroup[] = [
  ['TRANSPORT', [
    { l: 'TEMPO', t: 'r', min: 40, max: 220, st: 1,
      get: () => S.bpm, set: (v) => { S.bpm = v; ensureAudio().syncDelay(); refresh(); },
      f: (v) => `${Math.round(v)} BPM` },
    { l: 'DIVISION', t: 'e', opt: DIVS.map((d) => d[0]), get: () => S.div, set: (v) => { S.div = v; } },
    { l: 'SWING', t: 'r', min: 0, max: 70, st: 1, get: () => S.swing, set: (v) => { S.swing = v; }, f: (v) => `${Math.round(v)}%` },
    { l: 'DIRECTION', t: 'e', opt: DIRS, get: () => S.dir, set: (v) => { S.dir = v; } },
    { l: 'RUN', t: 'e', opt: ['STOPPED', 'RUNNING'], get: () => (S.run ? 1 : 0), set: (v) => { S.run = v === 1; } },
    { l: 'STEPS', t: 'r', min: 4, max: 32, st: 1, get: () => S.cols, set: (v) => { S.cols = Math.round(v); rebuildGrid(); }, f: (v) => `${Math.round(v)}` },
    { l: 'RANGE', t: 'r', min: 8, max: 32, st: 1, get: () => S.rows, set: (v) => { S.rows = Math.round(v); rebuildGrid(); }, f: (v) => `${Math.round(v)} ROWS` },
  ]],

  ['HARMONY', [
    { l: 'ROOT', t: 'e', opt: ROOTS, get: () => S.root, set: (v) => { S.root = v; refresh(); } },
    { l: 'SCALE', t: 'e', opt: SCALES.map((s) => s[0]), get: () => S.scale, set: (v) => { S.scale = v; refresh(); } },
    { l: 'OCTAVE', t: 'r', min: -2, max: 2, st: 1, get: () => S.octave, set: (v) => { S.octave = Math.round(v); }, f: signed },
    { l: 'TRANSPOSE', t: 'r', min: -12, max: 12, st: 1, get: () => S.transpose, set: (v) => { S.transpose = Math.round(v); }, f: (v) => `${signed(v)} ST` },
  ]],

  ['SEQUENCE', [
    { l: 'PROBABILITY', t: 'r', min: 5, max: 100, st: 1, get: () => S.prob, set: (v) => { S.prob = v; }, f: (v) => `${Math.round(v)}%` },
    { l: 'RATCHET', t: 'r', min: 0, max: 100, st: 1, get: () => S.ratchet, set: (v) => { S.ratchet = v; }, f: (v) => `${Math.round(v)}%` },
    { l: 'HUMANIZE', t: 'r', min: 0, max: 40, st: 1, get: () => S.humanize, set: (v) => { S.humanize = v; }, f: (v) => `${Math.round(v)} MS` },
    { l: 'DYNAMICS', t: 'r', min: 0, max: 80, st: 1, get: () => S.velspread, set: (v) => { S.velspread = v; }, f: (v) => `${Math.round(v)}%` },
    { l: 'RNDM DENSITY', t: 'r', min: 1, max: 24, st: 1, get: () => S.density, set: (v) => { S.density = Math.round(v); }, f: (v) => `${Math.round(v)} DOTS` },
  ]],

  ['MACHINE', [
    { l: 'EDITING', t: 'e', opt: S.mach.map((m) => m.name),
      get: () => S.edit, set: (v) => { S.edit = v; S.cur = v; refresh(); } },
    { l: 'OCTAVE', t: 'r', min: -3, max: 3, st: 1, get: () => M().oct, set: (v) => { M().oct = Math.round(v); }, f: signed },
    { l: 'LEVEL', t: 'r', min: 0, max: 1, st: 0.01, get: () => M().level, set: (v) => { M().level = v; }, f: pct },
    { l: 'ATTACK', t: 'r', min: 0.001, max: 1, st: 0.001, get: () => M().atk, set: (v) => { M().atk = v; }, f: (v) => `${Math.round(v * 1000)} MS` },
    { l: 'LENGTH', t: 'r', min: 0.05, max: 5, st: 0.01, get: () => M().len, set: (v) => { M().len = v; }, f: (v) => `${v.toFixed(2)} S` },
    { l: 'TONE', t: 'r', min: 0, max: 1, st: 0.01, get: () => M().tone, set: (v) => { M().tone = v; }, f: pct },
    { l: 'EDGE', t: 'r', min: 0, max: 1, st: 0.01, get: () => M().edge, set: (v) => { M().edge = v; }, f: pct },
    { l: 'DETUNE', t: 'r', min: 0, max: 60, st: 1, get: () => M().detune, set: (v) => { M().detune = v; }, f: (v) => `${Math.round(v)} C` },
    { l: 'PAN WIDTH', t: 'r', min: 0, max: 1, st: 0.01, get: () => M().spread, set: (v) => { M().spread = v; }, f: pct },
    { l: 'SEND REV', t: 'r', min: 0, max: 1, st: 0.01, get: () => M().rev, set: (v) => { M().rev = v; }, f: pct },
    { l: 'SEND DLY', t: 'r', min: 0, max: 1, st: 0.01, get: () => M().dly, set: (v) => { M().dly = v; }, f: pct },
  ]],

  ['BOUNCE', [
    { l: 'BOUNCES', t: 'r', min: 0, max: 12, st: 1, get: () => M().bounce, set: (v) => { M().bounce = Math.round(v); },
      f: (v) => (Math.round(v) === 0 ? 'OFF' : `${Math.round(v)}`) },
    { l: 'DROP', t: 'r', min: 0.03, max: 0.6, st: 0.005, get: () => M().bgap, set: (v) => { M().bgap = v; }, f: (v) => `${Math.round(v * 1000)} MS` },
    { l: 'ELASTICITY', t: 'r', min: 0.3, max: 0.98, st: 0.01, get: () => M().bratio, set: (v) => { M().bratio = v; }, f: pct },
    { l: 'DAMPING', t: 'r', min: 0.15, max: 0.95, st: 0.01, get: () => M().bdecay, set: (v) => { M().bdecay = v; }, f: pct },
  ]],

  ['SPACE', [
    { l: 'REVERB SIZE', t: 'r', min: 0.3, max: 8, st: 0.1, get: () => S.revSize, set: (v) => { S.revSize = v; withEngine((e) => e.rebuildImpulse()); }, f: (v) => `${v.toFixed(1)} S` },
    { l: 'REVERB MIX', t: 'r', min: 0, max: 1.6, st: 0.01, get: () => S.revMix, set: (v) => { S.revMix = v; withEngine((e) => e.setReverbMix(v)); }, f: pct },
    { l: 'DELAY TIME', t: 'e', opt: DLYDIV.map((d) => d[0]), get: () => S.dlyDiv, set: (v) => { S.dlyDiv = v; withEngine((e) => e.syncDelay()); } },
    { l: 'DELAY FDBK', t: 'r', min: 0, max: 0.9, st: 0.01, get: () => S.dlyFb, set: (v) => { S.dlyFb = v; withEngine((e) => e.setDelayFeedback(v)); }, f: pct },
    { l: 'DELAY MIX', t: 'r', min: 0, max: 1.4, st: 0.01, get: () => S.dlyMix, set: (v) => { S.dlyMix = v; withEngine((e) => e.setDelayMix(v)); }, f: pct },
    { l: 'DRIVE', t: 'r', min: 0, max: 1, st: 0.01, get: () => S.drive, set: (v) => { S.drive = v; withEngine((e) => e.setDrive()); }, f: pct },
    { l: 'MASTER', t: 'r', min: 0, max: 1.2, st: 0.01, get: () => S.master, set: (v) => { S.master = v; withEngine((e) => e.setMaster(v)); }, f: pct },
  ]],

  ['FIELD', [
    { l: 'PALETTE', t: 'e', opt: PALETTES.map((p) => p.name), get: () => S.palette, set: (v) => { S.palette = v; } },
    { l: 'HALO REACH', t: 'r', min: 0.6, max: 6, st: 0.1, get: () => S.halo, set: (v) => { S.halo = v; }, f: (v) => v.toFixed(1) },
    { l: 'FALLOFF', t: 'r', min: 0.6, max: 4, st: 0.05, get: () => S.falloff, set: (v) => { S.falloff = v; }, f: (v) => v.toFixed(2) },
    { l: 'DOT SIZE', t: 'r', min: 0.06, max: 0.42, st: 0.005, get: () => S.dot, set: (v) => { S.dot = v; }, f: pct2 },
    { l: 'SIZE SPREAD', t: 'r', min: 0, max: 1.4, st: 0.01, get: () => S.variance, set: (v) => { S.variance = v; }, f: pct },
    { l: 'BOW', t: 'r', min: 0, max: 0.2, st: 0.005, get: () => S.bow, set: (v) => { S.bow = v; }, f: pct },
    { l: 'SPREAD', t: 'r', min: 0, max: 2, st: 0.01, get: () => S.repel, set: (v) => { S.repel = v; }, f: pct },
    { l: 'RIPPLE SPD', t: 'r', min: 1, max: 12, st: 0.1, get: () => S.rspeed, set: (v) => { S.rspeed = v; }, f: (v) => v.toFixed(1) },
    { l: 'RIPPLE LIFE', t: 'r', min: 200, max: 2200, st: 10, get: () => S.rlife, set: (v) => { S.rlife = v; }, f: (v) => `${Math.round(v)} MS` },
    { l: 'SPRING', t: 'r', min: 0, max: 1.6, st: 0.01, get: () => S.spring, set: (v) => { S.spring = v; }, f: pct },
    { l: 'SHIMMER', t: 'r', min: 0, max: 0.6, st: 0.01, get: () => S.shimmer, set: (v) => { S.shimmer = v; }, f: pct },
    { l: 'TRAILS', t: 'r', min: 0, max: 0.95, st: 0.01, get: () => S.trails, set: (v) => { S.trails = v; }, f: pct },
    { l: 'PLAYHEAD', t: 'r', min: 0, max: 0.3, st: 0.005, get: () => S.playhead, set: (v) => { S.playhead = v; }, f: pct2 },
    { l: 'RESTING DOTS', t: 'r', min: 0.02, max: 0.6, st: 0.01, get: () => S.base, set: (v) => { S.base = v; }, f: pct },
  ]],
];
