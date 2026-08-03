import type { Setting } from '../types';
import { onRefresh } from './bus';
import { SPEC } from './spec';

const fmt = (it: Setting, v: number): string =>
  it.f ? it.f(v) : it.t === 'e' ? it.opt?.[Math.round(v)] ?? String(v) : String(Math.round(v * 100) / 100);

/** Builds the whole panel from SPEC — no per-control DOM work anywhere else. */
export function buildSettings(host: HTMLElement): { toggle: () => void } {
  const updaters: (() => void)[] = [];

  for (const [title, items] of SPEC) {
    const h = document.createElement('h3');
    h.textContent = title;
    host.appendChild(h);

    for (const it of items) {
      const row = document.createElement('div');
      row.className = 'row';
      const lab = document.createElement('span');
      lab.textContent = it.l;

      if (it.t === 'r') {
        const input = document.createElement('input');
        input.type = 'range';
        input.min = String(it.min ?? 0);
        input.max = String(it.max ?? 1);
        input.step = String(it.st ?? 0.01);
        const val = document.createElement('span');
        val.className = 'val';
        input.addEventListener('input', () => {
          it.set(Number(input.value));
          val.textContent = fmt(it, it.get());
        });
        row.append(lab, input, val);
        updaters.push(() => {
          input.value = String(it.get());
          val.textContent = fmt(it, it.get());
        });
      } else {
        const btn = document.createElement('button');
        const sync = (): void => {
          btn.textContent = fmt(it, it.get());
        };
        btn.addEventListener('click', () => {
          it.set((Math.round(it.get()) + 1) % (it.opt?.length ?? 1));
          sync();
        });
        row.classList.add('enum');
        row.append(lab, btn);
        updaters.push(sync);
      }
      host.appendChild(row);
    }
  }

  const syncAll = (): void => updaters.forEach((u) => u());
  syncAll();
  onRefresh(syncAll);

  return {
    toggle: () => {
      host.classList.toggle('hidden');
      syncAll();
    },
  };
}
