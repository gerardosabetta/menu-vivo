// Fixed adjustment axis shared by the band bars and the cone: −45% … +25%
export const AXIS_MIN = -45;
export const AXIS_MAX = 25;
export const AXIS_SPAN = AXIS_MAX - AXIS_MIN;

/** Pressure s ∈ [-1, 1], derived back from stored adj and band (docs/phases/phase-2-visible-rule.md). */
export function pressure(adj: number, bandLow: number, bandHigh: number): number {
  if (adj < 0 && bandLow < 0) return adj / -bandLow;
  if (adj > 0 && bandHigh > 0) return adj / bandHigh;
  return 0;
}
