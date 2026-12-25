// Adapt the 3D buffer independently of the HUD. A slow tab switch or one
// expensive seek must not demote a session. Recovery is intentionally slow
// so that the canvas is not reallocated back and forth during a firefight.
export const modes = {
  auto: { pixels: 3200000, ratio: 1.6, shadows: 30 },
  smooth: { pixels: 1480000, ratio: 1, shadows: 15 },
  high: { pixels: 5900000, ratio: 1.85, shadows: 60 },
};
export function quality(cpu = false) {
  let mode = 'auto',
    elapsed = 0,
    samples = 0,
    bad = 0,
    good = 0,
    level = 0;
  function reset() {
    elapsed = samples = bad = good = 0;
  }
  function choose(name) {
    if (!Object.hasOwn(modes, name)) return;
    mode = name;
    level = 0;
    reset();
  }
  function sample(dt) {
    if (mode !== 'auto' || !(dt > 0) || dt > 0.22) return;
    elapsed += dt;
    samples++;
    if (elapsed < 1.2) return;
    const fps = samples / elapsed;
    elapsed = samples = 0;
    bad = fps < 48 ? bad + 1 : 0;
    good = fps > 57 ? good + 1 : 0;
    if (bad >= 2 && level < 3) {
      level++;
      reset();
    } else if (good >= 9 && level > 0) {
      level--;
      reset();
    }
  }
  return {
    choose,
    sample,
    get mode() {
      return mode;
    },
    get economical() {
      return cpu || mode === 'smooth' || level >= 2;
    },
    get shadowRate() {
      return cpu ? 10 : modes[mode].shadows / (level >= 2 ? 2 : 1);
    },
    ratio(w, h, dpr) {
      const { pixels, ratio } = modes[mode];
      const limit = cpu ? (mode === 'smooth' ? 390000 : 620000) : pixels;
      return Math.max(0.25, Math.min(dpr, ratio, Math.sqrt(limit / (w * h))) * (1 - level * 0.125));
    },
  };
}
