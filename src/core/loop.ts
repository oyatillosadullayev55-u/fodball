export interface GameLoop {
  stop(): void;
}

/**
 * Qat'iy qadamli (fixed timestep) o'yin sikli: fizika har doim 1/120 s bilan
 * yuradi, render esa ekran chastotasida. Natija FPS'ga bog'liq emas.
 */
export function startLoop(
  update: (dt: number) => void,
  render: (frameDt: number) => void,
  step = 1 / 120,
): GameLoop {
  let last = performance.now();
  let acc = 0;
  let raf = 0;

  const frame = (now: number): void => {
    // Tab fonda qolsa katta sakrash bo'lmasligi uchun cheklaymiz.
    const frameDt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    acc += frameDt;
    while (acc >= step) {
      update(step);
      acc -= step;
    }
    render(frameDt);
    raf = requestAnimationFrame(frame);
  };

  raf = requestAnimationFrame(frame);
  return { stop: () => cancelAnimationFrame(raf) };
}
