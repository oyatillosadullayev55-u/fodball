/** Tasodifiy sonlar manbai: [0, 1). Testlarda urug' (seed) bilan takrorlanadi. */
export type Rng = () => number;

/** mulberry32 — kichik, tez va deterministik generator. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(items: readonly T[], rng: Rng): T {
  const item = items[Math.floor(rng() * items.length)];
  if (item === undefined) throw new Error('pick(): bo‘sh ro‘yxat');
  return item;
}
