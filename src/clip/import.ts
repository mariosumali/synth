import { ensureAudio } from '../audio/engine';
import { DIVS } from '../constants';
import { S } from '../state';
import { flashHint } from '../ui/hint';
import { analyzeClip, trimSilence } from './analyze';
import { applyRecreation } from './apply';
import { openTrimmer } from './trimmer';

const MAX_BYTES = 15 * 1024 * 1024;
/** Longest stretch of audio the grid can hold with any tempo in range. */
const MAX_SECONDS = 32;
/** Compressed audio balloons ~25× when decoded; don't let a feature film in.
 *  Anything under this opens in the trimmer, where a 32s window is chosen. */
const MAX_DECODE_SECONDS = 600;

const AUDIO_EXT = /\.(wav|mp3|m4a|aac|ogg|oga|flac|webm|aif|aiff)$/i;

export const looksLikeAudio = (f: File): boolean => f.type.startsWith('audio/') || AUDIO_EXT.test(f.name);

/** Decode a clip and open the trimmer; the recreation runs on what it keeps. */
export async function importClipFile(file: File): Promise<void> {
  if (file.size > MAX_BYTES) {
    flashHint('that clip is too big — keep it under 15 mb');
    return;
  }
  try {
    const eng = ensureAudio();
    const buf = await eng.ctx.decodeAudioData(await file.arrayBuffer());
    if (buf.duration > MAX_DECODE_SECONDS) {
      flashHint('that clip is too long — keep it under 10 minutes');
      return;
    }
    const sr = buf.sampleRate;
    // mono mixdown — pitch lives in the sum, not the width
    const mono = new Float32Array(buf.length);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) mono[i] += d[i] / buf.numberOfChannels;
    }
    // preview from the mixdown, so the big decoded stereo buffer can be freed
    const preview = eng.ctx.createBuffer(1, mono.length, sr);
    preview.copyToChannel(mono, 0);
    // the trimmer opens on the auto-detected sound region — capped at the
    // 32s a full grid can hold, so long clips start with a window to move,
    // and plain "drop and hit recreate" matches the old automatic path
    const [start, end] = trimSilence(mono, sr);
    if (end - start < sr * 0.05) {
      flashHint('that clip sounds empty');
      return;
    }
    openTrimmer({
      name: file.name,
      buffer: preview,
      mono,
      start: start / sr,
      end: Math.min(end, start + sr * MAX_SECONDS) / sr,
      onConfirm: (a, b) => void recreateSpan(mono, sr, a, b),
    });
  } catch {
    flashHint("couldn't read that file — try a wav or mp3");
  }
}

/** Analyse the chosen stretch of the clip and repaint the grid from it. */
async function recreateSpan(mono: Float32Array, sr: number, startS: number, endS: number): Promise<void> {
  const eng = ensureAudio();
  flashHint('listening…', 60000);
  // let the trimmer close and the hint paint before the analysis crunch
  await new Promise((r) => setTimeout(r, 30));
  let start = Math.floor(startS * sr);
  let end = Math.min(mono.length, Math.ceil(endS * sr));
  // snap silence the selection edges caught — the sound is what was chosen
  const [s0, s1] = trimSilence(mono.subarray(start, end), sr);
  end = Math.min(start + s1, start + s0 + sr * MAX_SECONDS);
  start += s0;
  if (end - start < sr * 0.05) {
    flashHint('that selection sounds empty');
    return;
  }
  const clip = mono.subarray(start, end);
  // a pure drum loop has no key — hand analysis the one already on the grid
  const analysis = analyzeClip(clip, sr, { root: S.root, scale: S.scale });
  if (!analysis) {
    flashHint("couldn't hear any notes in that selection");
    return;
  }
  applyRecreation(analysis);
  // a long selection's opening is all a 32-step loop can hold — say so
  const covered = analysis.cols * (60 / analysis.bpm) * DIVS[analysis.div % DIVS.length][1];
  const what = covered < (clip.length / sr) * 0.6 ? 'recreated its opening' : 'recreated';
  if (eng.ctx.state === 'running') {
    flashHint(`${what} — this is how the machines heard it`);
  } else {
    // without a user activation the context is still suspended and eng.now
    // is frozen — the next tap resumes it and playback starts
    flashHint(`${what} — tap anywhere to hear it`, 60000);
    addEventListener('pointerdown', () => flashHint('this is how the machines heard it'), { once: true });
  }
}

let picker: HTMLInputElement | null = null;

export function openClipPicker(): void {
  if (!picker) {
    picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = 'audio/*';
    picker.hidden = true;
    picker.addEventListener('change', () => {
      const f = picker?.files?.[0];
      if (f) void importClipFile(f);
      if (picker) picker.value = ''; // so picking the same file again still fires
    });
    document.body.appendChild(picker);
  }
  picker.click();
}

/** Dropping a clip anywhere on the page recreates it — no button hunt. */
export function bindClipDrop(): void {
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer?.files ?? []);
    if (files.length === 0) return; // text or link drags aren't for us
    const f = files.find(looksLikeAudio);
    if (f) void importClipFile(f);
    else flashHint("couldn't read that file — try a wav or mp3");
  });
}
