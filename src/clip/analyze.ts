import { DIVS, SCALES } from '../constants';
import { rms, spectrum } from './dsp';

/** One thing the clip did, quantised to a grid column. */
export interface ClipEvent {
  col: number;
  /** Pitch — or, for percussive hits, the spectral centroid's midi. */
  midi: number;
  /** Strength 0..1 across the whole clip. */
  energy: number;
  percussive: boolean;
  /** How much of the note is still there ~0.4s / ~0.9s after it struck. */
  sustain: number;
  hold: number;
}

export interface KeyGuess {
  root: number;
  scale: number;
}

export interface ClipAnalysis {
  bpm: number;
  div: number;
  cols: number;
  events: ClipEvent[];
  key: KeyGuess;
}

const FMIN = 50;
const FMAX = 1600;
const HARMONICS = 5;
const MAX_NOTES_PER_ONSET = 3;

export const midiOfHz = (hz: number): number => 69 + 12 * Math.log2(hz / 440);

/** First and last sample that rise above the clip's own noise floor. */
export function trimSilence(samples: Float32Array, sr: number): [number, number] {
  const hop = Math.max(1, Math.floor(sr * 0.01));
  const envelope: number[] = [];
  let peak = 0;
  for (let i = 0; i < samples.length; i += hop) {
    const v = rms(samples, i, Math.min(samples.length, i + hop));
    envelope.push(v);
    if (v > peak) peak = v;
  }
  // relative to the clip's own peak, but never below audibility — otherwise a
  // noise-floor-only clip would gate against itself and "contain" everything
  const gate = Math.max(peak * 0.03, 5e-4);
  let first = 0;
  while (first < envelope.length && envelope[first] < gate) first++;
  let last = envelope.length - 1;
  while (last > first && envelope[last] < gate) last--;
  return [first * hop, Math.min(samples.length, (last + 1) * hop)];
}

// ---------------------------------------------------------------------------
// Onsets and tempo — the rhythm skeleton everything else hangs from.

interface Onset {
  /** Seconds into the clip. */
  t: number;
  strength: number;
}

/**
 * Spectral flux: how much new energy each ~12ms frame brings. Notes and drum
 * hits spike it; a held chord barely moves it. This is what lets a bass note
 * repeating under a wall of sound still register as separate hits.
 */
function onsetEnvelope(samples: Float32Array, sr: number): { flux: Float32Array; hopS: number } {
  const frame = sr > 60000 ? 2048 : 1024;
  const hop = frame >> 1;
  const n = Math.max(0, Math.floor((samples.length - frame) / hop));
  const flux = new Float32Array(n);
  let prev: Float32Array | null = null;
  for (let t = 0; t < n; t++) {
    const mag = spectrum(samples, t * hop, frame, frame);
    // linear, not log: log flux inflates the phase-wobble of a held tone's
    // leakage bins into phantom beats; linear keeps attacks in proportion.
    // The first frame diffs against silence — the clip is trimmed, so sound
    // at sample 0 IS an attack, and losing it would shift the grid a step.
    let s = 0;
    for (let b = 1; b < mag.length; b++) {
      const d = prev ? mag[b] - prev[b] : mag[b];
      if (d > 0) s += d;
    }
    flux[t] = s;
    prev = mag;
  }
  return { flux, hopS: hop / sr };
}

/** Peaks of the flux that clear their own neighbourhood — the hits. */
function pickOnsets(flux: Float32Array, hopS: number): Onset[] {
  const n = flux.length;
  if (n < 4) return [];
  const sm = new Float32Array(n);
  for (let t = 0; t < n; t++) sm[t] = (flux[Math.max(0, t - 1)] + flux[t] + flux[Math.min(n - 1, t + 1)]) / 3;
  const win = Math.max(2, Math.round(0.35 / hopS));
  const prefix = new Float64Array(n + 1);
  for (let t = 0; t < n; t++) prefix[t + 1] = prefix[t] + sm[t];
  let gmax = 0;
  for (let t = 0; t < n; t++) if (sm[t] > gmax) gmax = sm[t];
  const minGap = Math.max(1, Math.round(0.06 / hopS));
  const out: Onset[] = [];
  let lastPick = -minGap;
  // from t=0, with silence assumed before the clip — the very first attack is
  // an onset too, and missing it would shift the whole grid one note late
  for (let t = 0; t < n - 2; t++) {
    const lo = Math.max(0, t - win);
    const hi = Math.min(n, t + win + 1);
    const localMean = (prefix[hi] - prefix[lo]) / (hi - lo);
    // the absolute floor matters: a held drone's residual flux is small but
    // steady, and a relative test alone would promote it to a phantom beat
    if (sm[t] <= localMean * 1.5 + gmax * 0.05) continue;
    const l1 = t >= 1 ? sm[t - 1] : 0;
    const l2 = t >= 2 ? sm[t - 2] : 0;
    if (sm[t] < l1 || sm[t] < l2 || sm[t] <= sm[t + 1] || sm[t] <= sm[t + 2]) continue;
    if (t - lastPick < minGap) continue;
    lastPick = t;
    out.push({ t: t * hopS, strength: sm[t] - localMean });
  }
  return out;
}

/** Autocorrelate the flux to find the beat; prefers song-like tempi. */
function tempoOf(flux: Float32Array, hopS: number): { beat: number; conf: number } {
  const n = flux.length;
  const lo = Math.max(1, Math.ceil(0.24 / hopS));
  const hi = Math.min(n - 2, Math.floor(1.5 / hopS));
  if (hi <= lo) return { beat: 0.5, conf: 0 };
  let best = lo;
  let bestScore = 0;
  let sum = 0;
  let count = 0;
  for (let lag = lo; lag <= hi; lag++) {
    let s = 0;
    for (let t = 0; t + lag < n; t++) s += flux[t] * flux[t + lag];
    s /= n - lag;
    // gentle pull toward 120 BPM so double/half-time ambiguity resolves sanely
    const w = Math.exp(-0.5 * Math.pow(Math.log2((lag * hopS) / 0.5) / 0.6, 2));
    const v = s * w;
    sum += v;
    count++;
    if (v > bestScore) {
      bestScore = v;
      best = lag;
    }
  }
  const mean = sum / Math.max(1, count);
  return { beat: best * hopS, conf: mean > 0 ? bestScore / mean : 0 };
}

/** A bpm and division that make one grid step last exactly `step` seconds. */
function fitStep(step: number): { bpm: number; div: number } | null {
  const usable = [0, 1, 3, 5]; // straight divisions only — no triplet grids
  let best: { bpm: number; div: number } | null = null;
  for (const d of usable) {
    const bpm = (60 * DIVS[d][1]) / step;
    if (bpm < 40 || bpm > 220) continue;
    if (!best || Math.abs(bpm - 108) < Math.abs(best.bpm - 108)) best = { bpm: Math.round(bpm), div: d };
  }
  return best;
}

// ---------------------------------------------------------------------------
// Pitch — harmonic summation over one onset's spectrum.

interface RawNote {
  midi: number;
  sal: number;
  mag: number;
}

/**
 * Pitches in one spectrum by harmonic summation: a real note scores at its
 * fundamental through all its overtones, while a lone spike scores once.
 */
function pitchesOf(mag: Float32Array, binHz: number): RawNote[] {
  const lo = Math.max(2, Math.ceil(FMIN / binHz));
  const hi = Math.min(mag.length - 2, Math.floor(FMAX / binHz));
  if (hi <= lo) return [];
  const sal = new Float32Array(hi + 2);
  // start one bin under the range so a fundamental sitting right on `lo`
  // still has a left neighbour and can be picked as a peak (96 kHz bass)
  for (let b = Math.max(1, lo - 1); b <= hi; b++) {
    let s = 0;
    for (let h = 1; h <= HARMONICS; h++) {
      const hb = b * h;
      if (hb >= mag.length) break;
      s += mag[hb] / h;
    }
    sal[b] = s;
  }
  const peaks: { b: number; v: number }[] = [];
  for (let b = lo; b < hi; b++) {
    if (sal[b] > sal[b - 1] && sal[b] >= sal[b + 1]) peaks.push({ b, v: sal[b] });
  }
  peaks.sort((a, z) => z.v - a.v);
  const top = peaks.length > 0 ? peaks[0].v : 0;

  const out: (RawNote & { b: number })[] = [];
  for (const p of peaks) {
    if (out.length >= MAX_NOTES_PER_ONSET || p.v < top * 0.3) break;
    const den = sal[p.b - 1] - 2 * sal[p.b] + sal[p.b + 1];
    const off = den !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (sal[p.b - 1] - sal[p.b + 1])) / den)) : 0;
    const midi = midiOfHz((p.b + off) * binHz);

    let ok = true;
    for (const a of out) {
      const gap = Math.abs(midi - a.midi);
      if (gap < 0.7) {
        ok = false;
        break;
      }
      // a peak an octave-ish from a louder note is usually its harmonics
      // bleeding through — expect ~1/h of the louder note's magnitude from
      // bleed alone (a saw's exact shape), and demand clearly more than that
      for (let h = 2; h <= HARMONICS; h++) {
        if (Math.abs(gap - 12 * Math.log2(h)) < 0.6 && mag[p.b] < (a.mag / h) * 1.5) {
          ok = false;
          break;
        }
      }
      if (!ok) break;
    }
    if (ok) out.push({ midi, sal: p.v, mag: mag[p.b], b: p.b });
  }
  return out;
}

/**
 * Geometric over arithmetic mean of mid-band POWER — noise ≈ 0.6, tone ≈ 0.
 * Power, not magnitude: magnitude flatness is dominated by the floor between
 * harmonics, so a note over room tone or reverb would read as noise.
 */
function flatnessOf(mag: Float32Array, binHz: number): number {
  const lo = Math.max(1, Math.ceil(300 / binHz));
  const hi = Math.min(mag.length - 1, Math.floor(8000 / binHz));
  if (hi <= lo) return 0;
  let logSum = 0;
  let sum = 0;
  const n = hi - lo + 1;
  for (let b = lo; b <= hi; b++) {
    const v = mag[b] * mag[b] + 1e-12;
    logSum += Math.log(v);
    sum += v;
  }
  return sum > 0 ? Math.exp(logSum / n) / (sum / n) : 0;
}

/**
 * Hiss and crack riding above the notes — snares and hats live up here. High
 * share of broadband power up top, with noise-like flatness, means a drum hit
 * is stacked on top of whatever pitches this onset carries.
 */
function highBandNoise(mag: Float32Array, binHz: number): { share: number; flat: number } {
  const lo = Math.max(1, Math.ceil(150 / binHz));
  const mid = Math.max(lo + 1, Math.ceil(3500 / binHz));
  const hi = Math.min(mag.length - 1, Math.floor(10000 / binHz));
  if (hi <= mid) return { share: 0, flat: 0 };
  let total = 0;
  let high = 0;
  let logSum = 0;
  const n = hi - mid + 1;
  for (let b = lo; b <= hi; b++) {
    const p = mag[b] * mag[b];
    total += p;
    if (b >= mid) {
      high += p;
      logSum += Math.log(p + 1e-12);
    }
  }
  return {
    share: total > 0 ? high / total : 0,
    flat: high > 0 ? Math.exp(logSum / n) / (high / n) : 0,
  };
}

/** Where the energy sits, as a midi note — rows drums onto the grid sanely. */
function centroidMidi(mag: Float32Array, binHz: number): number {
  const lo = Math.max(1, Math.ceil(150 / binHz));
  const hi = Math.min(mag.length - 1, Math.floor(8000 / binHz));
  let wsum = 0;
  let sum = 0;
  for (let b = lo; b <= hi; b++) {
    wsum += b * binHz * mag[b];
    sum += mag[b];
  }
  const hz = sum > 0 ? wsum / sum : 440;
  return Math.max(33, Math.min(93, midiOfHz(hz)));
}

/** Energy near one pitch's fundamental — for measuring how long it rings. */
const bandMag = (mag: Float32Array, hz: number, binHz: number): number => {
  const b = Math.round(hz / binHz);
  let s = 0;
  for (let i = Math.max(0, b - 1); i <= Math.min(mag.length - 1, b + 1); i++) s += mag[i];
  return s;
};

// ---------------------------------------------------------------------------
// Beat mode — real music: onsets land on a detected beat grid.

function beatEvents(samples: Float32Array, sr: number, onsets: Onset[], beat: number, fallbackKey: KeyGuess): ClipAnalysis | null {
  // median gap between hits decides eighths vs sixteenths
  const gaps = onsets.slice(1).map((o, i) => o.t - onsets[i].t).sort((a, z) => a - z);
  const median = gaps[gaps.length >> 1] ?? beat;
  const frac = median < beat * 0.45 ? 0.25 : 0.5;
  let step = beat * frac;
  // when the hits define a clean subdivision of the beat, snap to their own
  // pulse — autocorrelation can't see periods below its lag floor on short
  // fast clips, and a half-seen pulse would fold two hits into one column
  const sub = Math.round(beat / median);
  if (sub >= 2 && sub <= 8 && Math.abs(beat / sub - median) <= median * 0.15) step = beat / sub;
  const fit = fitStep(step);
  if (!fit) return null;

  const t0 = onsets[0].t;
  const dur = samples.length / sr;
  let cols = Math.min(32, Math.floor((dur - t0) / step + 0.5));
  if (cols >= 8) cols -= cols % 4; // land on a musical bar count
  if (cols < 4) return null;
  const endT = t0 + cols * step;

  const size = sr > 60000 ? 16384 : 8192;
  const binHz = sr / size;
  const events: ClipEvent[] = [];
  let maxStrength = 0;
  for (const o of onsets) maxStrength = Math.max(maxStrength, o.strength);

  for (let oi = 0; oi < onsets.length; oi++) {
    const o = onsets[oi];
    if (o.t >= endT) break;
    const col = Math.max(0, Math.min(cols - 1, Math.round((o.t - t0) / step)));
    // listen just past the transient so the drum's crack doesn't mask the note
    const at = Math.min(samples.length - 64, Math.floor((o.t + 0.012) * sr));
    const mag = spectrum(samples, at, size, size);
    const flat = flatnessOf(mag, binHz);
    const notes = pitchesOf(mag, binHz);
    const strength = o.strength / maxStrength;

    // ring measurements: the same narrow band, later — but never listening
    // past the next onset, whose attack (often this same pitch struck again)
    // would read as the old note still ringing
    const nextS = oi + 1 < onsets.length ? Math.floor(onsets[oi + 1].t * sr) : samples.length;
    const later = (dt: number): { mag: Float32Array; gain: number } | null => {
      const s = Math.floor((o.t + 0.012 + dt) * sr);
      const count = Math.min(size, nextS - s, samples.length - s - 64);
      if (count < 512) return null;
      // a Hann window's magnitude scales with its length — compensate so a
      // truncated listen still compares fairly against the full-size ref
      return { mag: spectrum(samples, s, count, size), gain: size / count };
    };
    const m4 = later(0.4);
    const m9 = later(0.9);

    if (flat > 0.25 || notes.length === 0) {
      // percussion — one hit per onset, rowed by where its energy sits
      events.push({ col, midi: centroidMidi(mag, binHz), energy: strength, percussive: true, sustain: 0, hold: 0 });
      continue;
    }
    // a drum can strike in the same instant as the notes — hear both. Listen
    // in a short window right AT the hit: a drum is over in ~40ms, and the
    // long pitch window would dilute it below notice
    const percSize = 2048;
    const percAt = Math.max(0, Math.min(samples.length - 64, Math.floor(o.t * sr)));
    const percMag = spectrum(samples, percAt, percSize, percSize);
    const hb = highBandNoise(percMag, sr / percSize);
    // power is quadratic, so even a loud snare owns only a few percent of the
    // band — ask for noise-shaped highs above a floor, not for a majority
    if (hb.share > 0.04 && hb.flat > 0.4) {
      events.push({
        col,
        midi: centroidMidi(percMag, sr / percSize),
        energy: strength * Math.min(1, Math.sqrt(hb.share) * 1.2),
        percussive: true,
        sustain: 0,
        hold: 0,
      });
    }
    for (const n of notes) {
      const hz = 440 * Math.pow(2, (n.midi - 69) / 12);
      const ref = bandMag(mag, hz, binHz) + 1e-9;
      events.push({
        col,
        midi: n.midi,
        energy: n.sal,
        percussive: false,
        sustain: m4 ? Math.min(1.5, (bandMag(m4.mag, hz, binHz) * m4.gain) / ref) : 0,
        hold: m9 ? Math.min(1.5, (bandMag(m9.mag, hz, binHz) * m9.gain) / ref) : 0,
      });
    }
  }
  if (events.length === 0) return null;

  // normalise pitched salience and percussive strength separately — they are
  // different units, and drums should not drown the melody (or vice versa)
  let maxSal = 0;
  for (const e of events) if (!e.percussive) maxSal = Math.max(maxSal, e.energy);
  for (const e of events) if (!e.percussive && maxSal > 0) e.energy /= maxSal;

  const kept = events.filter((e) => e.energy > 0.04);
  if (kept.length === 0) return null;
  // a pure drum loop has no key to detect — keep the one already on the grid
  const key = bestKey(kept) ?? fallbackKey;
  return { bpm: fit.bpm, div: fit.div, cols, events: kept, key };
}

// ---------------------------------------------------------------------------
// Grid mode — sparse or ambient clips with too few hits to find a beat:
// slice the clip evenly and follow each pitch across slices.

function fitTempo(duration: number, maxCols: number): { bpm: number; div: number; cols: number } {
  let best: { bpm: number; div: number; cols: number } | null = null;
  let bestScore = -Infinity;
  for (let d = 0; d < DIVS.length; d++) {
    const frac = DIVS[d][1];
    for (let cols = maxCols; cols >= 4; cols--) {
      const bpm = (60 * cols * frac) / duration;
      if (bpm < 40 || bpm > 220) continue;
      const score = cols * 1000 - Math.abs(bpm - 104);
      if (score > bestScore) {
        bestScore = score;
        best = { bpm: Math.round(bpm), div: d, cols };
      }
    }
  }
  if (best) return best;
  const d = DIVS.length - 1;
  const bpm = Math.min(220, Math.max(40, (60 * 4 * DIVS[d][1]) / duration));
  return { bpm: Math.round(bpm), div: d, cols: 4 };
}

function gridEvents(samples: Float32Array, sr: number, fallbackKey: KeyGuess): ClipAnalysis | null {
  const fit = fitTempo(samples.length / sr, 32);
  const cols = fit.cols;
  const slice = Math.floor(samples.length / cols);
  if (slice < 32) return null;
  const size = 16384;
  const binHz = sr / size;
  const sliceDur = slice / sr;

  interface Col {
    notes: RawNote[];
    flatness: number;
    attack: number;
    tail: number;
    rms: number;
  }
  const columns: Col[] = [];
  let peak = 0;
  let maxSal = 0;
  for (let c = 0; c < cols; c++) {
    const start = c * slice;
    const end = c === cols - 1 ? samples.length : start + slice;
    const colRms = rms(samples, start, end);
    peak = Math.max(peak, colRms);
    const mag = spectrum(samples, start, end - start, size);
    // long slices get extra listens tiled across them, so a note that lands
    // late in the slice still makes it into the column
    for (let off = start + size; off < end; off += size) {
      const late = spectrum(samples, Math.min(off, end - size), size, size);
      for (let i = 0; i < mag.length; i++) if (late[i] > mag[i]) mag[i] = late[i];
    }
    const raw = pitchesOf(mag, binHz);
    for (const n of raw) maxSal = Math.max(maxSal, n.sal);
    const q = Math.max(64, (end - start) >> 2);
    columns.push({
      notes: raw,
      flatness: flatnessOf(mag, binHz),
      attack: rms(samples, start, start + q),
      tail: rms(samples, end - q, end),
      rms: colRms,
    });
  }
  for (const col of columns) {
    if (col.rms < peak * 0.035 || maxSal <= 0) {
      col.notes = [];
      continue;
    }
    col.notes = col.notes.filter((n) => n.sal > maxSal * 0.06);
  }

  // merge each pitch's run of slices into one onset, so a held note plays
  // once instead of machine-gunning every step
  const events: ClipEvent[] = [];
  const consumed = new Set<string>();
  columns.forEach((col, c) => {
    col.notes.forEach((note, i) => {
      if (consumed.has(`${c}:${i}`)) return;
      let run = 1;
      let energy = note.sal;
      let last = note.midi;
      let lastEnergy = note.sal;
      let cc = c;
      while (cc + 1 < columns.length) {
        const next = columns[cc + 1];
        const j = next.notes.findIndex((m, jj) => !consumed.has(`${cc + 1}:${jj}`) && Math.abs(m.midi - last) < 0.6);
        if (j < 0) break;
        const cand = next.notes[j];
        // a genuine re-hit needs the whole mix to jump AND this pitch itself
        // to strike harder — a swell under a held note breaks neither
        if (next.attack > columns[cc].tail * 1.8 + 1e-6 && cand.sal > lastEnergy * 1.4 + 1e-6) break;
        consumed.add(`${cc + 1}:${j}`);
        energy = Math.max(energy, cand.sal);
        last = cand.midi;
        lastEnergy = cand.sal;
        run++;
        cc++;
      }
      const lastCol = columns[cc];
      const colSustain = lastCol.attack > 1e-6 ? Math.min(1, lastCol.tail / lastCol.attack) : 0;
      const ring = (run - 1 + colSustain) * sliceDur;
      const decay = run > 1 ? lastCol.tail / Math.max(col.attack, 1e-6) : colSustain;
      events.push({
        col: c,
        midi: note.midi,
        energy: energy / maxSal,
        percussive: col.flatness > 0.25,
        sustain: ring >= 0.35 ? Math.min(1.5, decay) : 0,
        hold: ring >= 0.8 ? Math.min(1.5, decay) : 0,
      });
    });
  });
  const kept = events.filter((e) => e.energy > 0.04);
  if (kept.length === 0) return null;
  const key = bestKey(kept) ?? fallbackKey;
  return { bpm: fit.bpm, div: fit.div, cols, events: kept, key };
}

// ---------------------------------------------------------------------------

/** The root and scale that cover the most of what the clip plays. */
export function bestKey(events: ClipEvent[]): KeyGuess | null {
  const pc = new Float32Array(12);
  let total = 0;
  let firstPc = -1;
  for (const e of events) {
    if (e.percussive) continue;
    const p = ((Math.round(e.midi) % 12) + 12) % 12;
    if (firstPc < 0) firstPc = p;
    pc[p] += e.energy;
    total += e.energy;
  }
  if (total <= 0) return null;

  let best: KeyGuess = { root: 0, scale: 0 };
  let bestScore = -Infinity;
  let bestCov = 0;
  for (let s = 0; s < SCALES.length; s++) {
    const steps = SCALES[s][1];
    if (steps.length === 12) continue; // chromatic trivially covers everything
    for (let r = 0; r < 12; r++) {
      let cov = 0;
      for (const st of steps) cov += pc[(r + st) % 12];
      cov /= total;
      if (cov > bestCov) bestCov = cov;
      // parsimony bias so a pentatonic beats a 7-note superset; root-energy
      // and opening-note nudges resolve equal-coverage modes to the clip's
      // centre — melodies tend to open on or near home
      const score = cov - steps.length * 0.02 + (pc[r] / total) * 0.01 + (r === firstPc ? 0.015 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = { root: r, scale: s };
      }
    }
  }
  if (bestCov < 0.85) {
    // the clip refuses to sit in a scale — go chromatic, rooted on its
    // loudest pitch class so the bottom row still lands on its centre
    const chrom = SCALES.findIndex((s) => s[1].length === 12);
    if (chrom >= 0) {
      let r = 0;
      for (let i = 1; i < 12; i++) if (pc[i] > pc[r]) r = i;
      return { root: r, scale: chrom };
    }
  }
  return best;
}

/**
 * Listen to a clip and plan its recreation. Rhythmic clips get a beat-aligned
 * grid built from their own onsets and tempo; sparse or ambient clips fall
 * back to even slicing. Returns null when there is nothing to hear.
 */
export function analyzeClip(
  samples: Float32Array,
  sr: number,
  fallbackKey: KeyGuess = { root: 0, scale: 0 },
): ClipAnalysis | null {
  if (samples.length < sr * 0.05) return null;
  const { flux, hopS } = onsetEnvelope(samples, sr);
  const onsets = pickOnsets(flux, hopS);
  const tempo = tempoOf(flux, hopS);
  if (onsets.length >= 6 && tempo.conf >= 1.5) {
    const beat = beatEvents(samples, sr, onsets, tempo.beat, fallbackKey);
    if (beat) return beat;
  }
  return gridEvents(samples, sr, fallbackKey);
}
