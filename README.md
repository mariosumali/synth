# SYNTH

A step sequencer where the grid is the instrument. **[Play it here](https://synth-mauve-xi.vercel.app).**

![The SYNTH grid mid-performance: glowing notes from all four machines, halos blending additively, ripples ringing around playing notes](docs/screenshot.jpg)

Columns are time, rows are notes, and colour tells you which machine placed what.
Every note is a *bounce* — a decaying burst of retriggers, like a dropped ball
settling — and the visuals ring the same physics, so sight and sound match.

## Run it

```bash
pnpm install
pnpm dev      # http://localhost:5173
pnpm build    # typecheck + bundle into dist/
```

Plain Web Audio and Canvas 2D. No dependencies yet.

## Playing

Honestly, just tap around — every control has a tooltip. The short version:

- **Drag** to paint notes; start on an existing note and the drag erases instead.
- **The coloured dots** pick your machine: pluck, bell, bass, dust, strum, vox.
- **VIBE** hops between five curated sound worlds. Your notes come along.
- **CLIP** uploads a sound clip — or just drop one anywhere on the page. A
  little trimmer opens on its waveform: drag the edges, preview, hit
  RECREATE, and the synth repaints the selection with its own machines — key,
  tempo, loop length and notes all come from the clip. UNDO brings your
  field back.
- **RNDM** scatters a chord-friendly melody; **ERASE** wipes, **UNDO** un-wipes.
- **BPM** scrubs sideways, **key** taps through scales, **SET** opens the full
  panel (~45 parameters).
- Keys: `space` run · `m` machine · `k` scale · `v` vibe · `c` clip · `z` undo ·
  `e` erase · `r` rndm · `s` settings · `↑ ↓` tempo.

## Poking at the code

The map, briefly: `audio/` holds the AudioContext graph, the six voices, and
the bounce physics (`trigger.ts`); `sequencer/scheduler.ts` is a lookahead
scheduler; `render/renderer.ts` draws the lattice, springs and ripples;
`clip/` listens to an uploaded clip (FFT pitch salience, key detection, onset
merging) and repaints it onto the grid; and `ui/spec.ts` is a table the whole
settings panel builds itself from.

Common additions:

- **A voice**: add a `Voice` to `audio/voices.ts`, a matching entry to `mach`
  in `state.ts`, and one colour per palette in `constants.ts`.
- **A setting**: a field in `types.ts`, a default in `state.ts`, one line in
  `ui/spec.ts`. No DOM work.
- **A palette**: one entry in `PALETTES`, one RGB triple per machine.
