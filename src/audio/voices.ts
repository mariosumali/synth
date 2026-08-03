import type { MachineParams } from '../types';
import type { AudioEngine } from './engine';

/** Returns the voice's envelope gain so the trigger can steal it on retrigger. */
export type Voice = (
  eng: AudioEngine,
  t: number,
  hz: number,
  amp: number,
  pan: number,
  p: MachineParams,
) => GainNode;

const noiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();

function noise(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.2), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buf);
  }
  return buf;
}

interface Tail {
  env: GainNode;
  pan: StereoPannerNode;
  end: number;
  /** Extra teardown for voices with feedback cycles, which never GC on their own. */
  kill?: () => void;
}

/** Shared output stage: envelope → panner → dry, plus per-machine sends. */
function envelope(eng: AudioEngine, t: number, dur: number, peak: number, pan: number, p: MachineParams): Tail {
  const ctx = eng.ctx;
  const env = ctx.createGain();
  const panner = ctx.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, pan));
  env.connect(panner);
  panner.connect(eng.dry);
  if (p.rev > 0.001) {
    const g = ctx.createGain();
    g.gain.value = p.rev;
    panner.connect(g);
    g.connect(eng.revSend);
  }
  if (p.dly > 0.001) {
    const g = ctx.createGain();
    g.gain.value = p.dly;
    panner.connect(g);
    g.connect(eng.dlySend);
  }
  const atk = Math.max(0.001, p.atk);
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t + atk);
  env.gain.exponentialRampToValueAtTime(0.0004, t + atk + dur);
  return { env, pan: panner, end: t + atk + dur + 0.08 };
}

function run(t: number, tail: Tail, ...srcs: AudioScheduledSourceNode[]): void {
  for (const s of srcs) {
    s.start(t);
    s.stop(tail.end);
  }
  const first = srcs[0];
  if (first) {
    first.onended = () => {
      tail.env.disconnect();
      tail.pan.disconnect();
      tail.kill?.();
    };
  }
}

/** tone: brightness and how far the filter falls · edge: resonance */
const pluck: Voice = (eng, t, hz, amp, pan, p) => {
  const ctx = eng.ctx;
  const dur = Math.max(0.06, p.len * 0.7);
  const tail = envelope(eng, t, dur, amp * p.level, pan, p);
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.Q.value = 0.4 + p.edge * 8;
  flt.frequency.setValueAtTime(Math.min(16000, 500 + p.tone * 7500), t);
  flt.frequency.exponentialRampToValueAtTime(180 + p.tone * 700, t + dur);
  flt.connect(tail.env);
  const a = ctx.createOscillator();
  a.type = 'sawtooth';
  a.frequency.value = hz;
  const b = ctx.createOscillator();
  b.type = 'sawtooth';
  b.frequency.value = hz;
  b.detune.value = p.detune;
  a.connect(flt);
  b.connect(flt);
  run(t, tail, a, b);
  return tail.env;
};

/** tone: FM index (how metallic) · edge: pushes the ratio inharmonic */
const bell: Voice = (eng, t, hz, amp, pan, p) => {
  const ctx = eng.ctx;
  const dur = Math.max(0.1, p.len);
  const tail = envelope(eng, t, dur, amp * p.level * 0.8, pan, p);
  const car = ctx.createOscillator();
  car.type = 'sine';
  car.frequency.value = hz;
  car.detune.value = p.detune * 0.5;
  const mod = ctx.createOscillator();
  mod.type = 'sine';
  mod.frequency.value = hz * (2 + p.edge * 3.01);
  const idx = ctx.createGain();
  idx.gain.setValueAtTime(hz * (0.2 + p.tone * 3), t);
  idx.gain.exponentialRampToValueAtTime(Math.max(1, hz * 0.05), t + dur);
  mod.connect(idx);
  idx.connect(car.frequency);
  car.connect(tail.env);
  run(t, tail, car, mod);
  return tail.env;
};

/** tone: filter cutoff · edge: how much square grit rides the sub */
const bass: Voice = (eng, t, hz, amp, pan, p) => {
  const ctx = eng.ctx;
  const dur = Math.max(0.08, p.len * 0.8);
  const tail = envelope(eng, t, dur, amp * p.level, pan, p);
  const flt = ctx.createBiquadFilter();
  flt.type = 'lowpass';
  flt.frequency.value = 90 + p.tone * 1400;
  flt.Q.value = 0.3 + p.edge * 2;
  flt.connect(tail.env);
  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.value = hz;
  const sq = ctx.createOscillator();
  sq.type = 'square';
  sq.frequency.value = hz;
  sq.detune.value = p.detune;
  const sqg = ctx.createGain();
  sqg.gain.value = 0.15 + p.edge * 0.5;
  sub.connect(flt);
  sq.connect(sqg);
  sqg.connect(flt);
  run(t, tail, sub, sq);
  return tail.env;
};

/** tone: string brightness and sustain · edge: pick hardness */
const strum: Voice = (eng, t, hz, amp, pan, p) => {
  const ctx = eng.ctx;
  const dur = Math.max(0.15, p.len * 1.2);
  const tail = envelope(eng, t, dur, amp * p.level, pan, p);
  // Karplus-Strong: a pick's worth of noise rings through a tuned feedback
  // delay; the lowpass in the loop is the string losing its highs first
  const burst = ctx.createBufferSource();
  burst.buffer = noise(ctx);
  const pick = ctx.createGain();
  pick.gain.setValueAtTime(1, t);
  pick.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.003, 0.022 - p.edge * 0.018));
  burst.connect(pick);
  const loops: AudioNode[] = [];
  const string = (cents: number): void => {
    const loop = ctx.createDelay(0.1);
    loop.delayTime.value = 1 / (hz * Math.pow(2, cents / 1200));
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 1200 + p.tone * 7800;
    // lowpass Q is in dB: the default (+1dB) puts a resonant peak in the loop
    // that pushes total gain past unity — the string then screams instead of dying
    damp.Q.value = -3;
    const fb = ctx.createGain();
    fb.gain.setValueAtTime(0.85 + p.tone * 0.13, t);
    // choke the loop before teardown so nothing keeps circulating afterwards
    fb.gain.setTargetAtTime(0, tail.end - 0.05, 0.012);
    pick.connect(loop);
    loop.connect(damp);
    damp.connect(fb);
    fb.connect(loop);
    damp.connect(tail.env);
    loops.push(loop, damp, fb);
  };
  string(0);
  if (p.detune > 0.5) string(p.detune);
  tail.kill = () => {
    for (const n of loops) n.disconnect();
  };
  run(t, tail, burst);
  return tail.env;
};

/** tone: vowel (oo → ah) · edge: breath riding the voice */
const vox: Voice = (eng, t, hz, amp, pan, p) => {
  const ctx = eng.ctx;
  const dur = Math.max(0.3, p.len * 1.5);
  const tail = envelope(eng, t, dur, amp * p.level * 0.8, pan, p);
  const f1 = 300 + p.tone * 500;
  const f2 = 870 + p.tone * 1000;
  const formant = (freq: number, q: number, g: number): BiquadFilterNode => {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = g;
    bp.connect(gain);
    gain.connect(tail.env);
    return bp;
  };
  // makeup gain: the narrow bands pass only a sliver of the sawtooth's energy,
  // so without it vox sits well under the other machines at the same level
  const bp1 = formant(f1, 9, 1.6);
  const bp2 = formant(f2, 11, 0.85);
  const a = ctx.createOscillator();
  a.type = 'sawtooth';
  a.frequency.value = hz;
  const b = ctx.createOscillator();
  b.type = 'sawtooth';
  b.frequency.value = hz;
  b.detune.value = Math.max(4, p.detune);
  a.connect(bp1);
  a.connect(bp2);
  b.connect(bp1);
  b.connect(bp2);
  // slow vibrato is most of what reads as "a voice"
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 4.5;
  const vib = ctx.createGain();
  vib.gain.value = hz * 0.007;
  lfo.connect(vib);
  vib.connect(a.frequency);
  vib.connect(b.frequency);
  const srcs: AudioScheduledSourceNode[] = [a, b, lfo];
  if (p.edge > 0.02) {
    const breath = ctx.createBufferSource();
    breath.buffer = noise(ctx);
    breath.loop = true;
    const bg = ctx.createGain();
    bg.gain.value = p.edge * 0.4;
    breath.connect(bg);
    bg.connect(bp1);
    bg.connect(bp2);
    srcs.push(breath);
  }
  run(t, tail, ...srcs);
  return tail.env;
};

/** tone: where the band sits above the pitch · edge: how narrow it whistles */
const dust: Voice = (eng, t, hz, amp, pan, p) => {
  const ctx = eng.ctx;
  const dur = Math.max(0.03, p.len * 0.4);
  const tail = envelope(eng, t, dur, amp * p.level * 0.9, pan, p);
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = Math.min(15000, hz * (0.5 + p.tone * 2.5));
  bp.Q.value = 1 + p.edge * 24;
  src.connect(bp);
  bp.connect(tail.env);
  run(t, tail, src);
  return tail.env;
};

export const VOICES: Voice[] = [pluck, bell, bass, dust, strum, vox];
