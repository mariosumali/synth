import { openClipPicker } from '../clip/import';
import { PALETTES } from '../constants';
import { grid, keyOf } from '../grid';
import { canUndo, push, undo } from '../history';
import { strongRow } from '../music';
import { cycleVibe, VIBES } from '../presets';
import { S } from '../state';
import { onRefresh, refresh } from './bus';

export function selectMachine(i: number): void {
  S.cur = i % S.mach.length;
  S.edit = S.cur;
  refresh();
}

export function cycleMachine(): void {
  selectMachine(S.cur + 1);
}

export function clearField(): void {
  if (grid.notes.size === 0) return;
  push();
  grid.notes.clear();
  refresh();
}

const randomRow = (preferStrong: boolean): number => {
  let r = Math.floor(Math.random() * grid.rows);
  // lean hard on chord tones so a scatter already sounds like a song
  if (preferStrong) for (let tries = 0; tries < 8 && !strongRow(r); tries++) r = Math.floor(Math.random() * grid.rows);
  return r;
};

export function scatterNotes(): void {
  push();
  for (let i = 0; i < S.density; i++) {
    const c = Math.floor(Math.random() * grid.cols);
    let r = randomRow(Math.random() < 0.75);
    // mostly the painting machine, plus low bass anchors and a little sparkle,
    // so one tap of RNDM lands closer to a song than a single flat voice
    let m = S.cur;
    const roll = Math.random();
    if (roll < 0.18) {
      m = 2;
      const floor = grid.rows - Math.ceil(grid.rows / 3);
      if (r < floor) r = floor + Math.floor(Math.random() * (grid.rows - floor));
    } else if (roll < 0.3) {
      m = [1, 3, 4][Math.floor(Math.random() * 3)]; // bell, dust or strum sparkle
    }
    grid.notes.set(keyOf(c, r), { m, mass: 0.7 + Math.random() * 0.6, seed: Math.random() });
  }
  refresh();
}

/** Phones drop the vibe's name — six buttons only fit with short labels. */
const PHONE = typeof matchMedia !== 'undefined' ? matchMedia('(max-width: 560px)') : null;

export function buildFooter(host: HTMLElement, toggleSettings: () => void): void {
  const erase = document.createElement('button');
  erase.textContent = 'ERASE';
  erase.title = 'clear the field (e) — UNDO brings it back';
  erase.addEventListener('click', clearField);

  const undoBtn = document.createElement('button');
  undoBtn.textContent = 'UNDO';
  undoBtn.title = 'undo paint / erase / rndm (z)';
  undoBtn.addEventListener('click', undo);

  // one dot per machine — tap to pick a colour directly, no blind cycling
  const machs = document.createElement('span');
  machs.className = 'machs';
  const dots = S.mach.map((m, i) => {
    const b = document.createElement('button');
    b.className = 'mdot';
    b.title = m.name;
    b.addEventListener('click', () => selectMachine(i));
    return b;
  });
  const machName = document.createElement('button');
  machName.title = 'machine (m)';
  machName.addEventListener('click', cycleMachine);
  machs.append(...dots, machName);

  const clip = document.createElement('button');
  clip.textContent = 'CLIP';
  clip.title = 'upload a sound clip — the machines repaint it (c)';
  clip.addEventListener('click', openClipPicker);

  const rndm = document.createElement('button');
  rndm.textContent = 'RNDM';
  rndm.title = 'scatter notes (r)';
  rndm.addEventListener('click', scatterNotes);

  const vibe = document.createElement('button');
  vibe.title = 'next vibe — a whole new sound world (v)';
  vibe.addEventListener('click', cycleVibe);

  const set = document.createElement('button');
  set.textContent = 'SET';
  set.title = 'settings (s)';
  set.addEventListener('click', toggleSettings);

  const sync = (): void => {
    const pal = PALETTES[S.palette % PALETTES.length].c;
    dots.forEach((b, i) => {
      const rgb = `rgb(${pal[i % pal.length].join(',')})`;
      b.style.background = rgb;
      b.style.boxShadow = i === S.cur ? `0 0 9px ${rgb}` : 'none';
      b.classList.toggle('on', i === S.cur);
    });
    machName.textContent = S.mach[S.cur].name;
    vibe.textContent = PHONE?.matches ? 'VIBE' : `VIBE·${VIBES[S.vibe % VIBES.length].name}`;
    undoBtn.classList.toggle('dim', !canUndo());
  };
  sync();
  onRefresh(sync);
  PHONE?.addEventListener('change', sync);

  const left = document.createElement('div');
  left.className = 'grp';
  left.append(erase, undoBtn);
  const right = document.createElement('div');
  right.className = 'grp';
  right.append(clip, rndm, vibe, set);
  host.append(left, machs, right);
}
