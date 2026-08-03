import type { PendingEvent, Ping } from '../types';

/** Audio-time events scheduled ahead; the renderer drains what has come due. */
export const pending: PendingEvent[] = [];

/** Live ripples, owned by the renderer. */
export const pings: Ping[] = [];
