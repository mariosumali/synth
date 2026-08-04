import { grid } from '../grid';
import { S } from '../state';
import { onRefresh, refresh } from './bus';

let el: HTMLDivElement | null = null;
let flash = '';
let flashTimer: ReturnType<typeof setTimeout> | undefined;

/** Borrow the hint line for a moment — progress and gentle errors live here. */
export function flashHint(msg: string, ms = 2600): void {
  flash = msg;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => {
    flash = '';
    refresh();
  }, ms);
  if (el) {
    el.textContent = msg;
    el.classList.add('show');
  }
}

/** A two-line coach for the first minute; it retires once the loop runs. */
export function buildHint(host: HTMLElement): void {
  el = document.createElement('div');
  el.id = 'hint';
  host.appendChild(el);

  let ran = false;
  const sync = (): void => {
    if (S.run) ran = true;
    const msg =
      flash !== ''
        ? flash
        : S.run
          ? ''
          : grid.notes.size === 0
            ? 'tap or drag the dots to paint a melody'
            : ran
              ? ''
              : 'press space or ▶ to play';
    if (el) {
      el.textContent = msg;
      el.classList.toggle('show', msg !== '');
    }
  };
  sync();
  onRefresh(sync);
}
