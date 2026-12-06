/** Random wait in milliseconds between `minSeconds` and `maxSeconds` (inclusive bounds). */
export function randomDelayMs(
  minSeconds: number,
  maxSeconds: number,
  rng: () => number = Math.random,
): number {
  const low = Math.min(minSeconds, maxSeconds);
  const high = Math.max(minSeconds, maxSeconds);
  return Math.round((low + rng() * (high - low)) * 1000);
}
