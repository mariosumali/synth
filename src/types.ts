export type RGB = [number, number, number];

export interface Palette {
  name: string;
  c: RGB[];
}

/** A painted note. `mass` stands in for velocity and length for now. */
export interface Note {
  m: number;
  mass: number;
  seed: number;
  sp0?: number;
  spAmp?: number;
}

export interface MachineParams {
  name: string;
  oct: number;
  level: number;
  atk: number;
  len: number;
  tone: number;
  edge: number;
  detune: number;
  spread: number;
  rev: number;
  dly: number;
  bounce: number;
  bgap: number;
  bratio: number;
  bdecay: number;
}

export interface Settings {
  bpm: number;
  div: number;
  swing: number;
  dir: number;
  run: boolean;
  cols: number;
  rows: number;
  root: number;
  scale: number;
  octave: number;
  transpose: number;
  prob: number;
  ratchet: number;
  humanize: number;
  velspread: number;
  density: number;
  cur: number;
  edit: number;
  mach: MachineParams[];
  revSize: number;
  revMix: number;
  dlyDiv: number;
  dlyFb: number;
  dlyMix: number;
  drive: number;
  master: number;
  palette: number;
  halo: number;
  falloff: number;
  dot: number;
  variance: number;
  bow: number;
  repel: number;
  apart: number;
  rspeed: number;
  rlife: number;
  spring: number;
  shimmer: number;
  trails: number;
  playhead: number;
  base: number;
  vibe: number;
}

/** An audio-time event the renderer consumes; r < 0 marks a playhead move. */
export interface PendingEvent {
  c: number;
  r: number;
  time: number;
  m: number;
  amp: number;
}

/** A live ripple, in animation-frame time. */
export interface Ping {
  c: number;
  r: number;
  t0: number;
  m: number;
  amp: number;
  life: number;
}

export interface Setting {
  l: string;
  t: 'r' | 'e';
  /** Plain-language tooltip, for people who don't speak synthesizer yet. */
  d?: string;
  min?: number;
  max?: number;
  st?: number;
  opt?: string[];
  get: () => number;
  set: (v: number) => void;
  f?: (v: number) => string;
}

export type SettingGroup = [string, Setting[]];
