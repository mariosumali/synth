type Listener = () => void;

const subs = new Set<Listener>();

/** Subscribe to settings changes; returns an unsubscribe. */
export const onRefresh = (fn: Listener): (() => void) => {
  subs.add(fn);
  return () => subs.delete(fn);
};

/** Broadcast that settings changed, so header, footer and panel resync. */
export const refresh = (): void => subs.forEach((fn) => fn());
