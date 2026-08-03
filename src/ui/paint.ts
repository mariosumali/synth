import { audio, ensureAudio } from '../audio/engine';
import { trigger } from '../audio/trigger';
import { grid, parseKey } from '../grid';
import type { Renderer } from '../render/renderer';
import { S } from '../state';

export function bindPaint(canvas: HTMLCanvasElement, renderer: Renderer): void {
  let down = false;
  let erasing = false;

  const apply = (k: string | null): void => {
    if (!k) return;
    if (erasing) {
      grid.notes.delete(k);
      return;
    }
    if (grid.notes.has(k)) return;
    const note = { m: S.cur, mass: 0.7 + Math.random() * 0.6, seed: Math.random() };
    grid.notes.set(k, note);
    // audition the dot you just placed
    const eng = audio();
    if (eng) {
      const [c, r] = parseKey(k);
      trigger(eng, note.m, eng.now + 0.02, r, c, 0.7, (Math.random() * 2 - 1) * S.mach[note.m].spread);
    }
  };

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    down = true;
    canvas.setPointerCapture(e.pointerId);
    const k = renderer.hitTest(e.clientX, e.clientY);
    erasing = k !== null && grid.notes.has(k);
    apply(k);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (down) apply(renderer.hitTest(e.clientX, e.clientY));
  });
  addEventListener('pointerup', () => {
    down = false;
  });
}
