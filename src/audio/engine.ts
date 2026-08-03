import { DLYDIV } from '../constants';
import { S } from '../state';

/**
 * dry ─ drive ─ master ─ out, with reverb and delay as parallel sends.
 * Voices connect to `dry` and, per machine, into `revSend` / `dlySend`.
 */
export class AudioEngine {
  readonly ctx: AudioContext;
  readonly dry: GainNode;
  readonly revSend: GainNode;
  readonly dlySend: GainNode;

  private readonly master: GainNode;
  private readonly shaper: WaveShaperNode;
  private readonly rev: ConvolverNode;
  private readonly revWet: GainNode;
  private readonly dly: DelayNode;
  private readonly dlyFb: GainNode;
  private readonly dlyWet: GainNode;

  constructor() {
    const ctx = new AudioContext();
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.shaper = ctx.createWaveShaper();
    this.shaper.oversample = '2x';
    this.dry = ctx.createGain();
    this.rev = ctx.createConvolver();
    this.revWet = ctx.createGain();
    this.revSend = ctx.createGain();
    this.dly = ctx.createDelay(4);
    this.dlyFb = ctx.createGain();
    this.dlyWet = ctx.createGain();
    this.dlySend = ctx.createGain();

    this.dry.connect(this.shaper);
    this.shaper.connect(this.master);
    // gentle bus compression glues the machines and stops pile-ups clipping
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    comp.attack.value = 0.008;
    comp.release.value = 0.25;
    this.master.connect(comp);
    // a brickwall limiter behind it so no setting can reach digital clipping
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    comp.connect(limiter);
    limiter.connect(ctx.destination);

    this.revSend.connect(this.rev);
    this.rev.connect(this.revWet);
    this.revWet.connect(this.master);

    this.dlySend.connect(this.dly);
    // hard clamp inside the feedback path: a runaway voice that blows up to
    // Infinity would otherwise circulate here forever (Inf × fb = Inf)
    const clip = ctx.createWaveShaper();
    clip.curve = new Float32Array([-1, 0, 1]);
    this.dly.connect(clip);
    clip.connect(this.dlyFb);
    this.dlyFb.connect(this.dly);
    this.dly.connect(this.dlyWet);
    this.dlyWet.connect(this.master);
    // a touch of delay into the reverb glues the echoes into the room
    this.dly.connect(this.revSend);

    this.setMaster(S.master);
    this.setDrive();
    this.setReverbMix(S.revMix);
    this.setDelayMix(S.dlyMix);
    this.setDelayFeedback(S.dlyFb);
    this.syncDelay();
    this.rebuildImpulse();
  }

  get now(): number {
    return this.ctx.currentTime;
  }

  /** Glide gains instead of stepping them, so dragging a slider never zippers. */
  private glide(param: AudioParam, v: number): void {
    param.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  setMaster(v: number): void {
    this.glide(this.master.gain, v);
  }

  setReverbMix(v: number): void {
    this.glide(this.revWet.gain, v);
  }

  setDelayMix(v: number): void {
    this.glide(this.dlyWet.gain, v);
  }

  setDelayFeedback(v: number): void {
    this.glide(this.dlyFb.gain, v);
  }

  syncDelay(): void {
    const t = (60 / S.bpm) * DLYDIV[S.dlyDiv % DLYDIV.length][1];
    this.dly.delayTime.setTargetAtTime(Math.min(3.9, t), this.ctx.currentTime, 0.05);
  }

  setDrive(): void {
    const n = 1024;
    const curve = new Float32Array(n);
    const k = S.drive * 18;
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = k > 0.01 ? Math.tanh(x * (1 + k)) / Math.tanh(1 + k) : x;
    }
    this.shaper.curve = curve;
  }

  rebuildImpulse(): void {
    const sr = this.ctx.sampleRate;
    const len = Math.max(sr * 0.05, Math.floor(sr * S.revSize));
    const pre = Math.floor(sr * 0.012); // a breath before the wash keeps hits distinct
    const buf = this.ctx.createBuffer(2, pre + len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // highs die off faster than lows, so the tail darkens like a room, not fizz
        const k = 0.55 - 0.4 * t;
        lp += (Math.random() * 2 - 1 - lp) * k;
        d[pre + i] = lp * 1.6 * Math.pow(1 - t, 2.4);
      }
    }
    this.rev.buffer = buf;
  }
}

let engine: AudioEngine | null = null;

export const audio = (): AudioEngine | null => engine;

/** Create (or resume) the context. Must first be called from a user gesture. */
export function ensureAudio(): AudioEngine {
  if (!engine) engine = new AudioEngine();
  if (engine.ctx.state === 'suspended') void engine.ctx.resume();
  return engine;
}
