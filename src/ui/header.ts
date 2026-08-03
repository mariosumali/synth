import { audio, ensureAudio } from '../audio/engine';
import { SCALES } from '../constants';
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
  bpm.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      setBpm(S.bpm - Math.sign(e.deltaY));
    },
    { passive: false },
  );

  const key = document.createElement('button');
  key.title = 'scale (k)';
  key.addEventListener('click', cycleScale);

  const sync = (): void => {
    run.textContent = S.run ? '■' : '▶';
    run.classList.toggle('on', S.run);
    bpm.textContent = `${Math.round(S.bpm)} BPM`;
    key.textContent = keyLabel();
  };
  sync();
  onRefresh(sync);

  const left = document.createElement('div');
  left.className = 'grp';
  left.append(run, bpm);
  host.append(left, key);
}
