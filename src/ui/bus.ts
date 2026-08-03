type Listener = () => void;

const subs = new Set<Listener>();
let queued = false;

/** Subscribe to settings changes; returns an unsubscribe. */
export const onRefresh = (fn: Listener): (() => void) => {
  subs.add(fn);
  return () => subs.delete(fn);
};

/**
 * Broadcast that settings changed, so header, footer and panel resync.
 * Coalesced: a burst of calls (a BPM scrub, a paint stroke) flushes once
 * on the next frame instead of thrashing every widget per event.
 */
export const refresh = (): void => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    subs.forEach((fn) => fn());
  });
};
