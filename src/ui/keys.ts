import { openClipPicker } from '../clip/import';
import { undo } from '../history';
import { cycleVibe } from '../presets';
import { S } from '../state';
import { clearField, cycleMachine, scatterNotes } from './footer';
import { cycleScale, setBpm, toggleRun } from './header';

export function bindKeys(toggleSettings: () => void): void {
  addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
    switch (e.key === ' ' ? ' ' : e.key.toLowerCase()) {
      case ' ':
        e.preventDefault();
        toggleRun();
        break;
      case 'm':
        cycleMachine();
        break;
      case 'k':
        cycleScale();
        break;
      case 'e':
        clearField();
        break;
      case 'r':
        scatterNotes();
        break;
      case 'v':
        cycleVibe();
        break;
      case 'c':
        openClipPicker();
        break;
      case 'z':
        undo();
        break;
      case 's':
        toggleSettings();
        break;
      case 'arrowup':
        e.preventDefault();
        setBpm(S.bpm + (e.shiftKey ? 5 : 1));
        break;
      case 'arrowdown':
        e.preventDefault();
        setBpm(S.bpm - (e.shiftKey ? 5 : 1));
        break;
    }
  });
}
