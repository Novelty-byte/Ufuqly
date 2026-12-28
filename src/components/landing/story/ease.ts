/** Slow at both ends. */
export const ease = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);
export const span = (t: number, from: number, to: number) => Math.min(1, Math.max(0, (t - from) / (to - from)));
