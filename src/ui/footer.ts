import { PALETTES } from '../constants';
import { grid, keyOf } from '../grid';
import { strongRow } from '../music';
import { S } from '../state';
import { onRefresh, refresh } from './bus';

export function cycleMachine(): void {
  S.cur = (S.cur + 1) % S.mach.length;
  S.edit = S.cur;
  refresh();
}

export function clearField(): void {
  grid.notes.clear();
  refresh();
}

export function scatterNotes(): void {
  for (let i = 0; i < S.density; i++) {
    const c = Math.floor(Math.random() * grid.cols);
    let r = Math.floor(Math.random() * grid.rows);
    // lean hard on chord tones so a scatter already sounds like a song
    if (Math.random() < 0.75) {
      for (let tries = 0; tries < 8 && !strongRow(r); tries++) r = Math.floor(Math.random() * grid.rows);
    }
    grid.notes.set(keyOf(c, r), { m: S.cur, mass: 0.7 + Math.random() * 0.6, seed: Math.random() });
  }
  refresh();
}

export function buildFooter(host: HTMLElement, toggleSettings: () => void): void {
  const erase = document.createElement('button');
  erase.textContent = 'ERASE';
  erase.title = 'clear the field (e)';
  erase.addEventListener('click', clearField);

  const mach = document.createElement('button');
  mach.title = 'machine (m)';
  mach.addEventListener('click', cycleMachine);

  const rndm = document.createElement('button');
  rndm.textContent = 'RNDM';
  rndm.title = 'scatter notes (r)';
  rndm.addEventListener('click', scatterNotes);

  const set = document.createElement('button');
  set.textContent = 'SET';
  set.title = 'settings (s)';
  set.addEventListener('click', toggleSettings);

  const sync = (): void => {
    const col = PALETTES[S.palette % PALETTES.length].c[S.cur % 4];
    mach.innerHTML = `<span class="swatch" style="background:rgb(${col.join(',')})"></span>${S.mach[S.cur].name}`;
    mach.title = 'machine (m)';
  };
  sync();
  onRefresh(sync);

  host.append(erase, mach, rndm, set);
}
