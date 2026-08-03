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
    comp.connect(ctx.destination);

    this.revSend.connect(this.rev);
    this.rev.connect(this.revWet);
    this.revWet.connect(this.master);

    this.dlySend.connect(this.dly);
    this.dly.connect(this.dlyFb);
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

  setMaster(v: number): void {
    this.master.gain.value = v;
  }

  setReverbMix(v: number): void {
    this.revWet.gain.value = v;
  }

  setDelayMix(v: number): void {
    this.dlyWet.gain.value = v;
  }

  setDelayFeedback(v: number): void {
    this.dlyFb.gain.value = v;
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
    const buf = this.ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.8);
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
