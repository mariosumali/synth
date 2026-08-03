import { audio } from '../audio/engine';
import { pending, pings } from '../audio/queues';
import { PALETTES, REDUCED_MOTION } from '../constants';
import { grid, keyOf, parseKey } from '../grid';
import { S } from '../state';
import type { RGB } from '../types';

const WHITE: RGB = [255, 255, 255];
const paletteOf = (i: number): RGB => PALETTES[S.palette].c[i % 4];

export interface Layout {
  sp: number;
  ox: number;
  oy: number;
}

export class Renderer {
  readonly layout: Layout = { sp: 24, ox: 0, oy: 0 };

  private readonly ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private playheadCol = -1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('SYNTH: no 2d context');
    this.ctx = ctx;

    const host = canvas.parentElement ?? canvas;
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
  }

  resize(): void {
    const host = this.canvas.parentElement ?? this.canvas;
    const box = host.getBoundingClientRect();
    this.w = box.width;
    this.h = box.height;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sp = Math.min(this.w / (grid.cols + 0.8), this.h / (grid.rows + 0.8), 44);
    this.layout.sp = sp;
    this.layout.ox = (this.w - sp * (grid.cols - 1)) / 2;
    this.layout.oy = (this.h - sp * (grid.rows - 1)) / 2;
  }

  private readonly pt = { x: 0, y: 0 };
  private jx = 0;
  private jy = 0;

  /** Push a cell away from live ripples, so activity shoulders itself room. */
  private displace(c: number, r: number, now: number): void {
    this.jx = 0;
    this.jy = 0;
    if (S.repel <= 0.01 || pings.length === 0 || REDUCED_MOTION) return;
    const sp = this.layout.sp;
    for (const p of pings) {
      const age = (now - p.t0) / p.life;
      if (age <= 0 || age >= 1) continue;
      const dc = c - p.c;
      const dr = r - p.r;
      const d2 = dc * dc + dr * dr;
      if (d2 === 0 || d2 > 36) continue;
      const env = Math.min(1, age * 4) * (1 - age);
      const mag = (S.repel * (0.3 + 0.7 * p.amp) * env * Math.exp(-d2 / 8) * sp * 0.9) / Math.sqrt(d2);
      this.jx += dc * mag;
      this.jy += dr * mag;
    }
  }

  /** Cell centre with the lattice bowed out around the middle, into `pt`. */
  private locate(c: number, r: number): void {
    const sp = this.layout.sp;
    const cx = (grid.cols - 1) / 2;
    const cy = (grid.rows - 1) / 2;
    const u = cx > 0 ? (c - cx) / cx : 0;
    const v = cy > 0 ? (r - cy) / cy : 0;
    const b = 1 + S.bow * (1 - (u * u + v * v) / 2);
    this.pt.x = this.w / 2 + (c - cx) * sp * b;
    this.pt.y = this.h / 2 + (r - cy) * sp * b;
  }

  /** Screen point to grid key, or null if the tap missed every dot. */
  hitTest(clientX: number, clientY: number): string | null {
    const box = this.canvas.getBoundingClientRect();
    const x = clientX - box.left;
    const y = clientY - box.top;
    let best: string | null = null;
    let bd = this.layout.sp * 0.55;
    for (let c = 0; c < grid.cols; c++) {
      for (let r = 0; r < grid.rows; r++) {
        this.locate(c, r);
        const d = Math.max(Math.abs(x - this.pt.x), Math.abs(y - this.pt.y));
        if (d < bd) {
          bd = d;
          best = keyOf(c, r);
        }
      }
    }
    return best;
  }

  start(): void {
    const loop = (now: number): void => {
      this.frame(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  private add(c: number, r: number, e: number, col: RGB): void {
    if (c < 0 || c >= grid.cols || r < 0 || r >= grid.rows || e <= 0) return;
    const i = (c * grid.rows + r) * 3;
    grid.field[i] += (col[0] / 255) * e;
    grid.field[i + 1] += (col[1] / 255) * e;
    grid.field[i + 2] += (col[2] / 255) * e;
  }

  private drainQueue(now: number): void {
    const eng = audio();
    if (!eng) return;
    while (pending.length > 0 && pending[0].time <= eng.now) {
      const p = pending.shift();
      if (!p) break;
      if (p.r < 0) {
        this.playheadCol = p.c;
        continue;
      }
      const note = grid.notes.get(keyOf(p.c, p.r));
      if (!note) continue; // erased mid-burst — drop its queued visuals
      pings.push({ c: p.c, r: p.r, t0: now, m: p.m, amp: p.amp, life: S.rlife * (0.5 + p.amp * 0.7) });
      note.sp0 = now;
      note.spAmp = p.amp;
    }
  }

  private accumulate(now: number): void {
    grid.field.fill(0);
    const seconds = now / 1000;

    // static halos, one per note
    grid.notes.forEach((n, k) => {
      const [c0, r0] = parseKey(k);
      const col = paletteOf(n.m);

      const shimmer = REDUCED_MOTION
        ? 1
        : 1 - S.shimmer * 0.5 + S.shimmer * 0.5 * Math.sin(seconds * 1.6 + n.seed * 6.3);

      // per-note mass drives reach and core size, so clusters vary
      const mass = 1 + (n.mass - 1) * S.variance * 2.2;

      let spring = 1;
      if (n.sp0 !== undefined) {
        const age = (now - n.sp0) / 420;
        if (age < 1) {
          spring = 1 + S.spring * (n.spAmp ?? 1) * Math.exp(-age * 4.2) * Math.cos(age * 13);
        } else {
          n.sp0 = undefined;
        }
      }

      // resting notes sit at half energy so a trigger has room to pop
      const gain = mass * shimmer * spring * 0.5;
      const reach = S.halo * (0.75 + 0.4 * mass);
      const span = Math.ceil(reach);

      for (let dc = -span; dc <= span; dc++) {
        for (let dr = -span; dr <= span; dr++) {
          const d = Math.abs(dc) + Math.abs(dr);
          if (d > reach) continue;
          const f = d === 0 ? 1 : Math.pow(1 - d / (reach + 0.4), S.falloff) * 0.62;
          this.add(c0 + dc, r0 + dr, f * gain, col);
        }
      }
    });

    // expanding trigger rings
    for (let i = pings.length - 1; i >= 0; i--) {
      const p = pings[i];
      const age = (now - p.t0) / p.life;
      if (age >= 1) {
        pings.splice(i, 1);
        continue;
      }
      const radius = age * S.rspeed;
      const amp = Math.pow(1 - age, 1.7) * 0.9 * p.amp;
      const col = paletteOf(p.m);
      const lo = Math.max(0, Math.floor(radius - 2));
      const hi = Math.ceil(radius + 2);

      for (let dc = -hi; dc <= hi; dc++) {
        for (let dr = -hi; dr <= hi; dr++) {
          const d = Math.abs(dc) + Math.abs(dr);
          if (d < lo - 1 || d > hi) continue;
          this.add(p.c + dc, p.r + dr, amp * Math.exp(-Math.pow(d - radius, 2) / 0.75), col);
        }
      }
    }

    if (this.playheadCol >= 0 && S.playhead > 0) {
      for (let r = 0; r < grid.rows; r++) this.add(this.playheadCol, r, S.playhead, WHITE);
    }
  }

  private frame(now: number): void {
    this.drainQueue(now);
    this.accumulate(now);

    const g = this.ctx;
    const sp = this.layout.sp;

    g.globalCompositeOperation = 'source-over';
    g.fillStyle = `rgba(0,0,0,${1 - S.trails * 0.92})`;
    g.fillRect(0, 0, this.w, this.h);

    // resting field
    g.beginPath();
    const baseR = Math.max(0.8, sp * 0.048);
    for (let c = 0; c < grid.cols; c++) {
      for (let r = 0; r < grid.rows; r++) {
        const i = (c * grid.rows + r) * 3;
        if (grid.field[i] + grid.field[i + 1] + grid.field[i + 2] > 0.05) continue;
        this.locate(c, r);
        this.displace(c, r, now);
        const x = this.pt.x + this.jx;
        const y = this.pt.y + this.jy;
        const rr = Math.max(0.4, baseR * (1 + (grid.jitter[c * grid.rows + r] - 0.85) * S.variance * 1.6));
        g.moveTo(x + rr, y);
        g.arc(x, y, rr, 0, Math.PI * 2);
      }
    }
    g.fillStyle = `rgba(214,214,214,${S.base})`;
    g.fill();

    // energised cells: flat dots, additively blended so crossings mix
    g.globalCompositeOperation = 'lighter';
    for (let c = 0; c < grid.cols; c++) {
      for (let r = 0; r < grid.rows; r++) {
        const i = (c * grid.rows + r) * 3;
        const R = grid.field[i];
        const G = grid.field[i + 1];
        const B = grid.field[i + 2];
        const e = Math.max(R, G, B);
        if (e <= 0.05) continue;

        const norm = 255 / e;
        const t = Math.min(e, 1.3) / 1.3;
        const radius = sp * S.dot * (0.55 + 1.9 * t);
        this.locate(c, r);
        this.displace(c, r, now);
        const a = Math.min(1, 0.35 + 0.8 * t);
        g.fillStyle = `rgba(${Math.min(255, R * norm) | 0},${Math.min(255, G * norm) | 0},${Math.min(255, B * norm) | 0},${a.toFixed(3)})`;
        g.beginPath();
        g.arc(this.pt.x + this.jx, this.pt.y + this.jy, radius, 0, Math.PI * 2);
        g.fill();
      }
    }

    g.globalCompositeOperation = 'source-over';
  }
}
