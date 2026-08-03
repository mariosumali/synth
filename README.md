# SYNTH

A step sequencer where the grid is the instrument.

![The SYNTH grid mid-performance: glowing notes from all four machines, halos blending additively, ripples ringing around playing notes](docs/screenshot.jpg)

Columns are time, rows are scale degrees, colour is which machine placed the
note. Every trigger is a *bounce*: a decaying burst of retriggers whose gaps
shrink geometrically, the way a dropped ball settles. Each bounce rings its own
ripple and springs its dot, so sight and sound share one physics.

![Bounce physics: each hop's gap shrinks by elasticity while the retrigger level decays by damping](docs/bounce.svg)

## Run it

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # typecheck + production bundle into dist/
pnpm preview    # serve the built bundle
pnpm typecheck
```

Web Audio and Canvas 2D at the core. Dependencies are welcome when they earn
their keep — there just aren't any yet.

## Playing

- **Tap or drag the grid** to paint notes. Pressing an existing note switches
  the drag to erase. Fast flicks paint unbroken lines.
- **Notes repel** — a cluster shoulders itself apart and warps the lattice
  around it, harder on the beat. PUSH APART in SET·FIELD tunes it.
- **ERASE** wipes the field clean; **UNDO** brings back the last paint, erase
  or scatter.
- **The dots by the machine name** pick the voice you paint with directly —
  PLUCK, BELL, BASS, DUST, STRUM (plucked string) and VOX (formant pad); the
  name beside them still cycles.
- **VIBE** cycles five curated sound worlds — tempo, scale, machine voicings,
  space and palette in one tap. Your notes survive the switch.
- **RNDM** scatters a melody that leans on chord tones, with bass anchors and
  sparkle mixed in.
- **BPM** scrubs horizontally (or scroll wheel). **Key** taps through scales.
- **SET** opens ~45 parameters across seven groups; every control has a
  plain-language tooltip, and group titles fold.
- Keys: `space` run · `m` machine · `k` scale · `v` vibe · `z` undo ·
  `e` erase · `r` rndm · `s` settings · `↑ ↓` tempo.

## Layout

```
src/
  main.ts            wiring: load save, build renderer, start transport
  state.ts           Settings object and defaults
  grid.ts            grid dims, note map, energy field, rebuild
  music.ts           row -> MIDI -> Hz
  constants.ts       palettes, scales, divisions, directions
  types.ts           shared interfaces
  storage.ts         localStorage session under key "synth.v2"
  presets.ts         VIBES — curated sound worlds applied over defaults
  history.ts         undo stack for the note field

  util/
    math.ts          clamp and the value formatters spec.ts uses

  audio/
    engine.ts        AudioContext graph: master, drive, reverb, delay
    voices.ts        six engines; `tone` and `edge` mean something per engine
    trigger.ts       bounce physics — turns one note into a burst
    queues.ts        visual events scheduled ahead, drained by the renderer

  sequencer/
    scheduler.ts     lookahead scheduler, swing, direction, probability

  render/
    renderer.ts      bowed lattice, note repulsion springs, ripples, additive draw

  ui/
    spec.ts          the settings table — add a control with one line
    settings.ts      builds and binds the panel from spec.ts
    header.ts        tempo + key
    footer.ts        erase / machine / rndm
    paint.ts         grid pointer painting, stroke interpolation
    keys.ts          keyboard shortcuts
    hint.ts          first-run coach line over the stage
    bus.ts           frame-coalesced refresh broadcast
```

## Extending

**A new synth engine.** Write a `Voice` in `audio/voices.ts` and append it to
`VOICES`, then add a matching entry to the `mach` array in `state.ts`. Voices
are indexed together, and each palette supplies one colour per machine, so a
seventh engine wants a seventh colour in each palette in `constants.ts`.

**A new setting.** Add the field to `Settings` in `types.ts`, a default in
`state.ts`, and one line to the right group in `ui/spec.ts`. The panel builds
itself from that table — no DOM work.

**A new palette.** One entry in `PALETTES`, one RGB triple per machine.

## Known gaps

- The bounce burst is scheduled at trigger time, so tempo changes mid-burst
  won't retime bounces already queued.
- One session persists. VIBES are curated sound presets, but there are no
  named slots for note patterns yet — `storage.ts` already round-trips
  settings plus notes, so slots are a small change.
- Notes carry no per-note velocity or length yet — `mass` stands in for both.
