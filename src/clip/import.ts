import { ensureAudio } from '../audio/engine';
import { DIVS } from '../constants';
import { S } from '../state';
import { flashHint } from '../ui/hint';
import { analyzeClip, trimSilence } from './analyze';
import { applyRecreation } from './apply';

const MAX_BYTES = 15 * 1024 * 1024;
/** Longest stretch of audio the grid can hold with any tempo in range. */
const MAX_SECONDS = 32;
/** Compressed audio balloons ~25× when decoded; don't let a podcast in. */
const MAX_DECODE_SECONDS = 120;

const AUDIO_EXT = /\.(wav|mp3|m4a|aac|ogg|oga|flac|webm|aif|aiff)$/i;

export const looksLikeAudio = (f: File): boolean => f.type.startsWith('audio/') || AUDIO_EXT.test(f.name);

/** Decode a clip, listen to it, and repaint the grid as its recreation. */
export async function importClipFile(file: File): Promise<void> {
  if (file.size > MAX_BYTES) {
    flashHint('that clip is too big — keep it under 15 mb');
    return;
  }
  flashHint('listening…', 60000);
  try {
    const eng = ensureAudio();
    const buf = await eng.ctx.decodeAudioData(await file.arrayBuffer());
    if (buf.duration > MAX_DECODE_SECONDS) {
      flashHint('that clip is too long — trim it to about 30 seconds');
      return;
    }
    // mono mixdown — pitch lives in the sum, not the width
    const mono = new Float32Array(buf.length);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < d.length; i++) mono[i] += d[i] / buf.numberOfChannels;
    }
    const [start, rawEnd] = trimSilence(mono, buf.sampleRate);
    const end = Math.min(rawEnd, start + buf.sampleRate * MAX_SECONDS);
    if (end - start < buf.sampleRate * 0.05) {
      flashHint('that clip sounds empty');
      return;
    }
    const clip = mono.subarray(start, end);
    // a pure drum loop has no key — hand analysis the one already on the grid
    const analysis = analyzeClip(clip, buf.sampleRate, { root: S.root, scale: S.scale });
    if (!analysis) {
      flashHint("couldn't hear any notes in that clip");
      return;
    }
    applyRecreation(analysis);
    // a long clip's opening is all a 32-step loop can hold — say so
    const covered = analysis.cols * (60 / analysis.bpm) * DIVS[analysis.div % DIVS.length][1];
    const what = covered < (clip.length / buf.sampleRate) * 0.6 ? 'recreated its opening' : 'recreated';
    if (eng.ctx.state === 'running') {
      flashHint(`${what} — this is how the machines heard it`);
    } else {
      // a drop carries no user activation, so the context is still suspended
      // and eng.now is frozen — the next tap resumes it and playback starts
      flashHint(`${what} — tap anywhere to hear it`, 60000);
      addEventListener('pointerdown', () => flashHint('this is how the machines heard it'), { once: true });
    }
  } catch {
    flashHint("couldn't read that file — try a wav or mp3");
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
