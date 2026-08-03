export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

export const pct = (v: number): string => `${Math.round(v * 100)}%`;

export const pct2 = (v: number): string => `${(v * 100).toFixed(1)}%`;

export const signed = (v: number): string => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`);
