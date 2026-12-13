// Concentration in a narrow peak matters more than absolute volume. A hiss
// can be loud without having a pitch. Interpolate between FFT bins in log power.
export function tonalPeaks(power: Float32Array, binHz: number, total: number) {
  const peaks: { hz: number; strength: number }[] = [];
  for (let i = 2; i < power.length - 1 && i * binHz <= 1800; i++) {
    const p = power[i];
    if (p < total * 0.024 || p <= power[i - 1] || p < power[i + 1]) continue;
    const left = Math.log(Math.max(1e-12, power[i - 1] / p));
    const right = Math.log(Math.max(1e-12, power[i + 1] / p));
    const hz = (i + (0.5 * (left - right)) / (left + right)) * binHz;
    if (hz >= 54 && hz <= 1600) peaks.push({ hz, strength: p / total });
  }
  return peaks.sort((a, b) => b.strength - a.strength);
}

type Peaks = ReturnType<typeof tonalPeaks>;
function harmonic(hz: number, lower: number) {
  const n = Math.round(hz / lower);
  return n >= 2 && n <= 8 && Math.abs(hz - lower * n) < hz * 0.023;
}

// A few concurrent traces are enough to show chord changes. Don't give
// each overtone of the same instrument its own line.
export function chordTones(peaks: Peaks) {
  return peaks
    .filter((p) => !peaks.some((low) => low.strength >= p.strength * 0.15 && harmonic(p.hz, low.hz)))
    .slice(0, 3)
    .map((p) => Math.log2(p.hz));
}

export function vocalPitch(peaks: Peaks) {
  // A single loud partial often sits an octave above the sung pitch.
  // Require two related peaks before filling a gap in periodicity.
  const root = peaks.find((p) => p.hz >= 65 && peaks.some((high) => harmonic(high.hz, p.hz)));
  return root?.hz ?? null;
}

// Keep pitches supported by several nearby frames, even when an overtone
// briefly takes their place in the top three. Stop at the first rest.
export function sustainedTones(frames: number[][], levels: Float32Array, center: number) {
  if (levels[center] <= 0.0015) return [];
  const notes = [...frames[center]];
  for (const before of frames[center - 1]) {
    if (notes.some((p) => Math.abs(before - p) < 0.75 / 12)) continue;
    const after = frames[center + 1].find((p) => Math.abs(before - p) < 0.75 / 12);
    if (after !== undefined) notes.push((before + after) / 2);
  }
  const result: number[] = [];
  for (const note of notes) {
    let support = 1,
      sum = note;
    for (const direction of [-1, 1]) {
      for (let step = 1; step <= 3; step++) {
        const at = center + step * direction;
        if (levels[at] <= 0.0015) break;
        const nearby = frames[at].find((p) => Math.abs(p - note) < 0.75 / 12);
        if (nearby !== undefined) {
          support++;
          sum += nearby;
        }
      }
    }
    if (support >= 4) result.push((note + sum / support) / 2);
    if (result.length === 3) break;
  }
  return result;
}
