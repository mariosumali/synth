import { midiToHz, rowToMidi } from '../music';
import { S } from '../state';
import type { AudioEngine } from './engine';
import { pending } from './queues';
import { VOICES } from './voices';

/**
 * One note is a bounce, not a hit. Gaps shrink by `bratio` while amplitude
 * decays by `bdecay`, which is what a dropped ball does — so a high
 * elasticity gives that accelerating clatter into silence. Every bounce
 * queues its own visual event, so the dots ring in time with what you hear.
 */
/** The last-triggered voice group per machine+pitch, for retrigger stealing. */
const active = new Map<string, GainNode[]>();

export function trigger(
  eng: AudioEngine,
  machineIndex: number,
  startTime: number,
  rowFromTop: number,
  col: number,
  velocity: number,
  pan: number,
): void {
  const p = S.mach[machineIndex];
  const voice = VOICES[machineIndex % VOICES.length];
  const hz = midiToHz(rowToMidi(rowFromTop) + p.oct * 12);

  // steal: the same note struck again while still ringing fades out fast, so
  // a line of repeated dots reads as distinct hits instead of one long drone
  const key = `${machineIndex}:${hz.toFixed(1)}`;
  const prev = active.get(key);
  if (prev) {
    for (const env of prev) {
      if (env.gain.cancelAndHoldAtTime) env.gain.cancelAndHoldAtTime(startTime);
      env.gain.setTargetAtTime(0.0001, startTime, 0.02);
    }
  }

  const bounces = Math.round(p.bounce);
  let t = startTime;
  let amp = velocity;
  let gap = p.bgap * ((60 / S.bpm) / 0.5);

  const envs: GainNode[] = [];
  for (let i = 0; i <= bounces; i++) {
    envs.push(voice(eng, t, hz, amp, pan, p));
    pending.push({ c: col, r: rowFromTop, time: t, m: machineIndex, amp: Math.min(1, amp) });

    amp *= p.bdecay;
    gap *= p.bratio;
    t += Math.max(0.012, gap);
    if (amp < 0.02) break;
  }
  active.set(key, envs);
}
