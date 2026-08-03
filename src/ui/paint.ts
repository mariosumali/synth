import { audio, ensureAudio } from '../audio/engine';
import { trigger } from '../audio/trigger';
import { grid, parseKey } from '../grid';
import { push, snapshot } from '../history';
import type { Renderer } from '../render/renderer';
import { S } from '../state';
import { refresh } from './bus';

export function bindPaint(canvas: HTMLCanvasElement, renderer: Renderer): void {
  let down = false;
  let erasing = false;
  let changed = false;
  let before: ReturnType<typeof snapshot> | null = null;
  let lastX = 0;
  let lastY = 0;

  const apply = (k: string | null): void => {
    if (!k) return;
    if (erasing) {
      if (grid.notes.delete(k)) {
        changed = true;
        refresh();
      }
      return;
    }
    if (grid.notes.has(k)) return;
    const note = { m: S.cur, mass: 0.7 + Math.random() * 0.6, seed: Math.random() };
    grid.notes.set(k, note);
    changed = true;
    // audition the dot you just placed
    const eng = audio();
    if (eng) {
      const [c, r] = parseKey(k);
      trigger(eng, note.m, eng.now + 0.02, r, c, 0.7, (Math.random() * 2 - 1) * S.mach[note.m].spread);
    }
    refresh();
  };

  const release = (): void => {
    if (down && changed && before) push(before);
    down = false;
    before = null;
  };

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    down = true;
    changed = false;
    before = snapshot();
    lastX = e.clientX;
    lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    const k = renderer.hitTest(e.clientX, e.clientY);
    erasing = k !== null && grid.notes.has(k);
    apply(k);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!down) return;
    // walk the segment so a fast flick paints an unbroken line, not a dashed one
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    const steps = Math.min(64, Math.ceil(Math.hypot(dx, dy) / Math.max(4, renderer.layout.sp * 0.45)));
    for (let i = 1; i <= steps; i++) apply(renderer.hitTest(lastX + (dx * i) / steps, lastY + (dy * i) / steps));
    lastX = e.clientX;
    lastY = e.clientY;
  });
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
}
