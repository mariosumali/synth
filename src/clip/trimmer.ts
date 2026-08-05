import { ensureAudio } from '../audio/engine';
import { S } from '../state';
import { refresh } from '../ui/bus';
import { clamp } from '../util/math';

export interface TrimRequest {
  name: string;
  /** Original decoded audio, for honest-sounding preview. */
  buffer: AudioBuffer;
  /** Mono mixdown the analyser will eat. */
  mono: Float32Array;
  /** Default selection in seconds — the auto-detected sound region. */
  start: number;
  end: number;
  onConfirm: (start: number, end: number) => void;
}

const MIN_SPAN = 0.1;

let host: HTMLElement | null = null;
let teardown: (() => void) | null = null;

function close(): void {
  teardown?.();
  teardown = null;
  host?.remove();
  host = null;
}

/**
 * A little cutting board between the drop and the recreation: the waveform,
 * two draggable edges, a preview, and one button that means yes.
 */
export function openTrimmer(req: TrimRequest): void {
  close();
  const sr = req.buffer.sampleRate;
  const dur = req.mono.length / sr;
  let selA = clamp(req.start, 0, dur - MIN_SPAN);
  let selB = clamp(req.end, selA + MIN_SPAN, dur);
  let playPos: number | null = null;
  let stopPreview: (() => void) | null = null;

  // trimming while the loop plays is chaos — pause, and give it back on cancel
  const wasRunning = S.run;
  S.run = false;
  refresh();

  host = document.createElement('div');
  host.id = 'trim';

  const card = document.createElement('div');
  card.className = 'trim-card';

  const head = document.createElement('div');
  head.className = 'trim-head';
  const name = document.createElement('span');
  name.className = 'trim-name';
  name.textContent = req.name.toUpperCase();
  const cancelBtn = document.createElement('button');
  cancelBtn.textContent = '✕';
  cancelBtn.title = 'never mind (esc)';
  head.append(name, cancelBtn);

  const wave = document.createElement('div');
  wave.className = 'trim-wave';
  const canvas = document.createElement('canvas');
  wave.appendChild(canvas);

  const caption = document.createElement('div');
  caption.className = 'trim-cap';
  caption.textContent = 'drag the edges — the machines recreate what’s inside';

  const foot = document.createElement('div');
  foot.className = 'trim-foot';
  const playBtn = document.createElement('button');
  playBtn.textContent = '▶';
  playBtn.title = 'preview the selection';
  const durLabel = document.createElement('span');
  durLabel.className = 'trim-dur';
  const goBtn = document.createElement('button');
  goBtn.className = 'on';
  goBtn.textContent = 'RECREATE';
  goBtn.title = 'repaint the grid as this selection';
  foot.append(playBtn, durLabel, goBtn);

  card.append(head, wave, caption, foot);
  host.appendChild(card);
  document.body.appendChild(host);

  // ---- waveform peaks, one min/max pair per css pixel
  const g = canvas.getContext('2d');
  let peaksLo = new Float32Array(0);
  let peaksHi = new Float32Array(0);
  let w = 0;
  let h = 0;

  const buildPeaks = (): void => {
    const box = wave.getBoundingClientRect();
    w = Math.max(1, Math.round(box.width));
    h = Math.max(1, Math.round(box.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    g?.setTransform(dpr, 0, 0, dpr, 0, 0);
    peaksLo = new Float32Array(w);
    peaksHi = new Float32Array(w);
    const per = req.mono.length / w;
    for (let x = 0; x < w; x++) {
      let lo = 0;
      let hi = 0;
      const s0 = Math.floor(x * per);
      const s1 = Math.min(req.mono.length, Math.max(s0 + 1, Math.floor((x + 1) * per)));
      // stride long columns — the shape survives, the cost doesn't
      const stride = Math.max(1, Math.floor((s1 - s0) / 400));
      for (let i = s0; i < s1; i += stride) {
        const v = req.mono[i];
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      peaksLo[x] = lo;
      peaksHi[x] = hi;
    }
  };

  const xOf = (t: number): number => (t / dur) * w;

  const draw = (): void => {
    if (!g) return;
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#0b0b0b';
    g.fillRect(0, 0, w, h);
    const mid = h / 2;
    const amp = h * 0.46;
    const ax = xOf(selA);
    const bx = xOf(selB);
    // the selection glows faintly so "inside" reads at a glance
    g.fillStyle = 'rgba(255,255,255,0.07)';
    g.fillRect(ax, 0, bx - ax, h);
    for (let x = 0; x < w; x++) {
      g.fillStyle = x >= ax && x <= bx ? '#ddd' : '#3a3a3a';
      const yLo = mid - peaksHi[x] * amp;
      const yHi = mid - peaksLo[x] * amp;
      g.fillRect(x, yLo, 1, Math.max(1, yHi - yLo));
    }
    g.fillStyle = '#fff';
    g.fillRect(ax - 1, 0, 2, h);
    g.fillRect(bx - 1, 0, 2, h);
    if (playPos !== null) {
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillRect(xOf(playPos), 0, 1, h);
    }
    const span = selB - selA;
    durLabel.textContent = `${span.toFixed(1)}S OF ${dur.toFixed(1)}S${span > 32 ? ' · FIRST 32S USED' : ''}`;
  };

  buildPeaks();
  draw();
  const ro = new ResizeObserver(() => {
    buildPeaks();
    draw();
  });
  ro.observe(wave);

  // ---- dragging: whichever edge is nearer follows the pointer
  let dragging: 'a' | 'b' | null = null;
  const timeAt = (clientX: number): number => {
    const box = wave.getBoundingClientRect();
    return clamp(((clientX - box.left) / box.width) * dur, 0, dur);
  };
  wave.addEventListener('pointerdown', (e) => {
    wave.setPointerCapture(e.pointerId);
    const t = timeAt(e.clientX);
    dragging = Math.abs(t - selA) <= Math.abs(t - selB) ? 'a' : 'b';
    if (dragging === 'a') selA = clamp(t, 0, selB - MIN_SPAN);
    else selB = clamp(t, selA + MIN_SPAN, dur);
    stopPreview?.();
    draw();
  });
  wave.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const t = timeAt(e.clientX);
    if (dragging === 'a') selA = clamp(t, 0, selB - MIN_SPAN);
    else selB = clamp(t, selA + MIN_SPAN, dur);
    draw();
  });
  const release = (): void => {
    dragging = null;
  };
  wave.addEventListener('pointerup', release);
  wave.addEventListener('pointercancel', release);

  // ---- preview the selection through the real output
  const play = (): void => {
    if (stopPreview) {
      stopPreview();
      return;
    }
    const eng = ensureAudio();
    const src = eng.ctx.createBufferSource();
    src.buffer = req.buffer;
    const vol = eng.ctx.createGain();
    vol.gain.value = 0.9;
    src.connect(vol);
    vol.connect(eng.ctx.destination);
    const t0 = eng.ctx.currentTime;
    const a = selA;
    src.start(t0, a, selB - a);
    let raf = 0;
    const tick = (): void => {
      playPos = a + (eng.ctx.currentTime - t0);
      draw();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const cleanup = (): void => {
      cancelAnimationFrame(raf);
      playPos = null;
      try {
        src.stop();
      } catch {
        // already ended
      }
      src.disconnect();
      vol.disconnect();
      stopPreview = null;
      playBtn.textContent = '▶';
      draw();
    };
    stopPreview = cleanup;
    src.onended = () => {
      if (stopPreview === cleanup) cleanup();
    };
    playBtn.textContent = '■';
  };
  playBtn.addEventListener('click', play);

  const cancel = (): void => {
    close();
    S.run = wasRunning;
    refresh();
  };
  cancelBtn.addEventListener('click', cancel);
  goBtn.addEventListener('click', () => {
    const a = selA;
    const b = selB;
    close();
    req.onConfirm(a, b);
  });

  // the app's shortcuts (space runs the loop, c opens the picker…) stay
  // outside this card; esc is ours
  host.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') cancel();
  });
  host.tabIndex = -1;

  teardown = () => {
    stopPreview?.();
    ro.disconnect();
  };
  goBtn.focus();
}
