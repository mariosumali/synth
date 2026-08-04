import { audio } from '../audio/engine';
import { pending } from '../audio/queues';
import { trigger } from '../audio/trigger';
import { DIVS } from '../constants';
import { grid, keyOf } from '../grid';
import { S } from '../state';
import { clamp } from '../util/math';

const LOOKAHEAD = 0.15;
const TICK_MS = 25;
const PENDING_CAP = 3000;

let clockWorker: Worker | null = null;

/** Background tabs throttle page timers to ~1Hz; a worker clock keeps ticking. */
function makeClock(tick: () => void): void {
  try {
    const src = `setInterval(() => postMessage(0), ${TICK_MS});`;
    clockWorker = new Worker(URL.createObjectURL(new Blob([src], { type: 'application/javascript' })));
    clockWorker.onmessage = tick;
  } catch {
    setInterval(tick, TICK_MS);
  }
}

let nextTime = 0;
let col = -1;
let ppDir = 1;
let stepIdx = 0;

/** Back to the top of the loop — a fresh pattern should be heard from bar 1. */
export function resetPlayhead(): void {
  col = -1;
  ppDir = 1;
  stepIdx = 0;
}

const stepDur = (): number => (60 / S.bpm) * DIVS[S.div % DIVS.length][1];

function advance(): void {
  const cols = grid.cols;
  switch (S.dir) {
    case 1:
      col = (col - 1 + cols) % cols;
      break;
    case 2:
      if (cols < 2) {
        col = 0;
        break;
      }
      col += ppDir;
      if (col >= cols) {
        col = cols - 2;
        ppDir = -1;
      } else if (col < 0) {
        col = 1;
        ppDir = 1;
      }
      break;
    case 3:
      col = Math.floor(Math.random() * cols);
      break;
    default:
      col = (col + 1) % cols;
  }
}

function scheduleStep(t: number): void {
  const eng = audio();
  if (!eng) return;
  advance();
  const swung = t + (stepIdx++ % 2 === 1 ? stepDur() * (S.swing / 100) * 0.6 : 0);
  pending.push({ c: col, r: -1, time: swung, m: 0, amp: 0 });

  for (let r = 0; r < grid.rows; r++) {
    const note = grid.notes.get(keyOf(col, r));
    if (!note) continue;
    if (Math.random() * 100 > S.prob) continue;
    const vel = clamp(note.mass * (1 - (S.velspread / 100) * Math.random()) * 0.9, 0.04, 1);
    const time = Math.max(eng.now + 0.01, swung + ((Math.random() * 2 - 1) * S.humanize) / 1000);
    const pan = (Math.random() * 2 - 1) * S.mach[note.m].spread;
    trigger(eng, note.m, time, r, col, vel, pan);
    if (Math.random() * 100 < S.ratchet) trigger(eng, note.m, time + stepDur() / 2, r, col, vel * 0.75, pan);
  }
}

export function startTransport(): void {
  makeClock(() => {
    const eng = audio();
    // a suspended context freezes eng.now — scheduling into it would either
    // stall or burst; wait for the gesture that resumes it (also iOS wake-ups)
    if (!eng || !S.run || eng.ctx.state !== 'running') return;
    // resync after a pause or a background-tab stall
    if (nextTime < eng.now - 0.25) nextTime = eng.now + 0.05;
    while (nextTime < eng.now + LOOKAHEAD) {
      scheduleStep(nextTime);
      nextTime += stepDur();
    }
    // the renderer only drains while visible; don't let a hidden tab hoard events
    if (pending.length > PENDING_CAP) pending.splice(0, pending.length - PENDING_CAP / 2);
  });
}
