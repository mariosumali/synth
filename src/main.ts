import { ensureAudio } from './audio/engine';
import { rebuildGrid } from './grid';
import { Renderer } from './render/renderer';
import { startTransport } from './sequencer/scheduler';
import { S } from './state';
import { load, save } from './storage';
import { buildFooter } from './ui/footer';
import { buildHeader } from './ui/header';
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
bindPaint(canvas, renderer);
bindKeys(toggle);
startTransport();

// the first gesture anywhere unlocks the AudioContext
addEventListener('pointerdown', () => ensureAudio(), { once: true, capture: true });

setInterval(save, 2500);
addEventListener('pagehide', save);
