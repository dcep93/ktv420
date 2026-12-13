// Concentration in a narrow peak matters more than absolute volume. A hiss
// can be loud without having a pitch. Interpolate between FFT bins in log power.
export function tonalPeaks(power: Float32Array, binHz: number, total: number, threshold = 0.024) {
  const peaks: { hz: number; strength: number }[] = [];
  for (let i = 2; i < power.length - 1 && i * binHz <= 1800; i++) {
    const p = power[i];
    if (p < total * threshold || p <= power[i - 1] || p < power[i + 1]) continue;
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
    .slice(0, 6)
    .map((p) => Math.log2(p.hz));
}

export function vocalPitch(peaks: Peaks) {
  // A single loud partial often sits an octave above the sung pitch.
  // Require two related peaks before filling a gap in periodicity.
  const root = peaks.find((p) => p.hz >= 65 && peaks.some((high) => harmonic(high.hz, p.hz)));
  return root?.hz ?? null;
}

// Choose the strongest sustained voices over a short centered window.
// Ranking by a single frame used to chop held notes into fragments as the
// instruments traded places. Keep two spare frames for a masked chord tone.
export function sustainedTones(frames: number[][], levels: Float32Array, center: number) {
  if (levels[center] <= 0.0015) return [];
  const tolerance = 0.67 / 12;
  const candidates = [...frames[center]];
  for (const d of [1, 2]) {
    if (levels[center - d] <= 0.0015) break;
    for (const pitch of frames[center - d]) {
      if (candidates.some((p) => Math.abs(p - pitch) < tolerance)) continue;
      for (let next = 1; d + next <= 3; next++) {
        if (levels[center + next] <= 0.0015) break;
        const after = frames[center + next].find((p) => Math.abs(p - pitch) < tolerance);
        if (after !== undefined) {
          candidates.push((pitch + after) / 2);
          break;
        }
      }
    }
  }
  const notes: { pitch: number; weight: number }[] = [];
  for (const candidate of candidates) {
    let sum = 0,
      weight = 0,
      support = 0;
    for (const direction of [-1, 1]) {
      for (let step = direction === -1 ? 0 : 1; step <= 4; step++) {
        const at = center + direction * step;
        if (levels[at] <= 0.0015) break;
        const frame = frames[at];
        const rank = frame.findIndex((p) => Math.abs(p - candidate) < tolerance);
        if (rank < 0) continue;
        const score = (5 - step) / (1 + 0.31 * rank);
        weight += score;
        sum += score * frame[rank];
        support++;
      }
    }
    if (support >= 4 && weight >= 8.5 && !notes.some((n) => Math.abs(n.pitch - sum / weight) < tolerance)) {
      notes.push({ pitch: sum / weight, weight });
    }
  }
  return notes
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((n) => n.pitch);
}

// Repair short gaps or octave flips only if the same contour resumes on
// the other side. Never bridge silence or quantize the singer to semitones.
export function vocalContour(raw: Float32Array, levels: Float32Array, i: number) {
  const pitch = raw[i];
  if (levels[i] <= 0.0015) return NaN;
  let support = 0;
  for (const direction of [-1, 1]) {
    for (let j = 1; j <= 4; j++) {
      const at = i + direction * j;
      if (levels[at] <= 0.0015) break;
      if (Math.abs(raw[at] - pitch) < 1.75 / 12) support++;
    }
  }
  if (support >= 4) {
    const a = raw[i - 1],
      b = raw[i + 1];
    if (Math.abs(a - pitch) < 0.75 / 12 && Math.abs(b - pitch) < 0.75 / 12) return (a + 4 * pitch + b) / 6;
    return pitch;
  }
  for (let left = 1; left <= 4; left++) {
    const a = raw[i - left];
    if (levels[i - left] <= 0.0015) break;
    if (!(Math.abs(a - raw[i - left - 1]) < 1 / 12)) continue;
    for (let right = 1; left + right <= 5; right++) {
      const b = raw[i + right];
      if (levels[i + right] <= 0.0015) break;
      if (!(Math.abs(b - raw[i + right + 1]) < 1 / 12 && Math.abs(a - b) < 1 / 12)) continue;
      const expected = (right * a + left * b) / (left + right);
      if (!Number.isFinite(pitch) && left + right <= 3) return expected;
      if (Math.abs(Math.abs(pitch - expected) - 1) < 1.5 / 12) return expected;
    }
  }
  return support >= 3 ? pitch : NaN;
}
