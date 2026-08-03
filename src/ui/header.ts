import { audio, ensureAudio } from '../audio/engine';
import { SCALES } from '../constants';
import { grid } from '../grid';
import { keyLabel } from '../music';
import { S } from '../state';
import { clamp } from '../util/math';
import { onRefresh, refresh } from './bus';

export function setBpm(v: number): void {
  S.bpm = clamp(Math.round(v), 40, 220);
  audio()?.syncDelay();
  refresh();
}

export function cycleScale(): void {
  S.scale = (S.scale + 1) % SCALES.length;
  refresh();
}

export function toggleRun(): void {
  ensureAudio();
  S.run = !S.run;
  refresh();
}

export function buildHeader(host: HTMLElement): void {
  const run = document.createElement('button');
  run.title = 'run (space)';
  run.addEventListener('click', toggleRun);

  const bpm = document.createElement('span');
  bpm.className = 'bpm';
  bpm.title = 'drag or scroll';
  let anchorX = 0;
  let anchorBpm = 0;
  bpm.addEventListener('pointerdown', (e) => {
    anchorX = e.clientX;
    anchorBpm = S.bpm;
    bpm.setPointerCapture(e.pointerId);
  });
  bpm.addEventListener('pointermove', (e) => {
    if (bpm.hasPointerCapture(e.pointerId)) setBpm(anchorBpm + (e.clientX - anchorX) * 0.25);
  });
  // accumulate fractional wheel deltas so trackpads scrub as well as mice
  let wheelAcc = 0;
  bpm.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      wheelAcc += e.deltaY;
      const step = Math.trunc(wheelAcc / 40);
      if (step !== 0) {
        wheelAcc -= step * 40;
        setBpm(S.bpm - step);
      }
    },
    { passive: false },
  );

  const key = document.createElement('button');
  key.title = 'scale (k)';
  key.addEventListener('click', cycleScale);

  const sync = (): void => {
    run.textContent = S.run ? '■' : '▶';
    run.classList.toggle('on', S.run);
    // notes waiting but transport stopped — glow so the next step is obvious
    run.classList.toggle('pulse', !S.run && grid.notes.size > 0);
    bpm.textContent = `${Math.round(S.bpm)} BPM`;
    key.textContent = keyLabel();
  };
  sync();
  onRefresh(sync);

  const credit = document.createElement('a');
  credit.className = 'credit';
  credit.href = 'https://mariosumali.com';
  credit.target = '_blank';
  credit.rel = 'noopener';
  credit.textContent = 'MARIOSUMALI.COM';
  credit.title = 'created by Mario Sumali';

  const left = document.createElement('div');
  left.className = 'grp';
  left.append(run, bpm);
  host.append(left, credit, key);
}
