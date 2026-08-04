import { audio, ensureAudio } from './audio/engine';
import { bindClipDrop } from './clip/import';
import { rebuildGrid } from './grid';
import { Renderer } from './render/renderer';
import { startTransport } from './sequencer/scheduler';
import { S } from './state';
import { load, save } from './storage';
import { buildFooter } from './ui/footer';
import { buildHeader } from './ui/header';
import { buildHint } from './ui/hint';
import { bindKeys } from './ui/keys';
import { bindPaint } from './ui/paint';
import { buildSettings } from './ui/settings';

load();
S.run = false; // audio can only start from a gesture anyway
rebuildGrid();

const canvas = document.getElementById('field') as HTMLCanvasElement;
const renderer = new Renderer(canvas);
renderer.start();

const { toggle } = buildSettings(document.getElementById('panel') as HTMLElement);
buildHeader(document.getElementById('hdr') as HTMLElement);
buildFooter(document.getElementById('ftr') as HTMLElement, toggle);
buildHint(document.getElementById('stage') as HTMLElement);
bindPaint(canvas, renderer);
bindKeys(toggle);
bindClipDrop();
startTransport();

// any gesture unlocks (or re-wakes) the AudioContext — iOS suspends it freely
addEventListener('pointerdown', () => ensureAudio(), { capture: true });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && audio()) ensureAudio();
});

setInterval(save, 2500);
addEventListener('pagehide', save);
