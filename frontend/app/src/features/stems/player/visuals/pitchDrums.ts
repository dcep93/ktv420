// Each sample covers 25 ms. Measure attacks against their immediate surroundings,
// not the loudest hit in the file. Lookahead comes from the worker's chunk margin.
export const DRUM_CONTEXT = 12;

function attack(band: Float32Array, i: number) {
  return band[i] - Math.max(band[i - 1], band[i - 2], band[i - 3]) * 0.82;
}

function strike(band: Float32Array, i: number, floor: number) {
  const rise = attack(band, i);
  if (rise < floor || rise < 0.39 * band[i]) return 0;
  let peak = 0;
  for (let d = -DRUM_CONTEXT; d <= DRUM_CONTEXT; d++) {
    peak = Math.max(peak, band[i + d]);
    if (!d || Math.abs(d) > 3) continue;
    const nearby = attack(band, i + d);
    if (nearby > rise || (nearby === rise && d < 0)) return 0;
  }
  if (rise < 0.19 * peak) return 0;
  return Math.max(band[i], band[i + 1]);
}

// The first three layers contain isolated hits. The fourth records how long
// the top hit rings, so a closed hat or snare transient can't light a long trail.
export function drumEvents(bands: Float32Array[], hits: Float32Array[], offset: number) {
  const [low, mid, high] = bands;
  const [kicks, snares, cymbals, tails] = hits;
  for (let k = 0; k < kicks.length; k++) {
    const i = k + offset;
    const bass = strike(low, i, 0.008),
      body = strike(mid, i, 0.008),
      top = strike(high, i, 0.003);
    const thump = Math.max(low[i], low[i + 1]);
    const snap = Math.max(mid[i], mid[i + 1]);
    if (bass > 0.68 * snap && bass > 0.27 * high[i]) kicks[k] = bass;
    if (body > 0.51 * thump && body > 0.68 * high[i]) snares[k] = body;
    if (!top) continue;
    let tail = 0;
    for (let j = 2; j <= DRUM_CONTEXT; j++) {
      if (high[i + j] < Math.max(0.0018, 0.095 * top) && high[i + j - 1] < 0.14 * top) break;
      if (j >= 4 && attack(high, i + j) > 0.44 * top) break;
      if (high[i + j] > 0.13 * top && high[i + j] > 0.47 * mid[i + j]) tail = j;
    }
    // A crash sustains a wash of treble well above the previous cymbal
    // bed. A snare with a bright attack usually loses it within 100 ms.
    let before = 0,
      wash = 0;
    for (let j = 4; j <= 9; j++) {
      before += high[i - j];
      wash += Math.min(high[i + j], top);
    }
    if (tail >= 7 && wash > Math.max(top * 2.35, before * 1.33, snap * 0.79)) tails[k] = tail;
    if (tails[k] || top > 0.55 * snap) cymbals[k] = top;
  }
}
