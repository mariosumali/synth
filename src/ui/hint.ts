import { grid } from '../grid';
import { S } from '../state';
import { onRefresh } from './bus';

/** A two-line coach for the first minute; it retires once the loop runs. */
export function buildHint(host: HTMLElement): void {
  const el = document.createElement('div');
  el.id = 'hint';
  host.appendChild(el);

  let ran = false;
  const sync = (): void => {
    if (S.run) ran = true;
    const msg = S.run
      ? ''
      : grid.notes.size === 0
        ? 'tap or drag the dots to paint a melody'
        : ran
          ? ''
          : 'press space or ▶ to play';
    el.textContent = msg;
    el.classList.toggle('show', msg !== '');
  };
  sync();
  onRefresh(sync);
}
