// Four simultaneous channels on a common beat axis. Interpolate each axis
// independently so one lamp can hang motionless while its partner passes it.
type Channels = [number, number, number, number];
type Knot = { beat: number; value: Channels; slope: Channels };

function track(data: unknown, name: string, minimum: Channels, maximum: Channels) {
  if (!Array.isArray(data) || data.length < 2) throw Error(`Expected at least two duet ${name} cues`);
  let last = -Infinity;
  const knots = data.map((row, i): Knot => {
    if (!Array.isArray(row) || row.length !== 5 || !row.every(Number.isFinite) ||
        row[0] <= last || minimum.some((lo, k) => row[k + 1] < lo || row[k + 1] > maximum[k])) {
      throw Error(`Invalid duet ${name} cue ${i + 1}`);
    }
    last = row[0];
    return { beat: last, value: [row[1], row[2], row[3], row[4]], slope: [0, 0, 0, 0] };
  });

  // Harmonic-mean tangents preserve momentum through a pass, brake into
  // a reversal and keep a written hold perfectly still. No spline overshoot.
  for (let n = 1; n < knots.length - 1; n++) {
    const a = knots[n - 1], b = knots[n], c = knots[n + 1];
    for (let k = 0; k < 4; k++) {
      const before = (b.value[k] - a.value[k]) / (b.beat - a.beat);
      const after = (c.value[k] - b.value[k]) / (c.beat - b.beat);
      if (before * after > 0) b.slope[k] = 2 * before * after / (before + after);
    }
  }

  return (beat: number): Channels => {
    let low = 0, high = knots.length - 1;
    while (high > low + 1) {
      const mid = (low + high) >>> 1;
      if (knots[mid].beat <= beat) low = mid;
      else high = mid;
    }
    const a = knots[low], b = knots[high], length = b.beat - a.beat;
    const t = Math.min(1, Math.max(0, (beat - a.beat) / length)), v = 1 - t;
    const ease = t * t * (3 - 2 * t);
    const out: Channels = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      out[i] = a.value[i] + ease * (b.value[i] - a.value[i]) +
        length * v * t * (v * a.slope[i] - t * b.slope[i]);
    }
    return out;
  };
}

export function compileDuet(data: unknown) {
  if (!data || typeof data !== 'object' || !('paths' in data) || !('levels' in data)) {
    throw Error('Expected duet paths and levels');
  }
  // Paths are in percent of the venue's playing width and flying height.
  const position = track(data.paths, 'paths', [-48, 0, -48, 0], [48, 100, 48, 100]);
  const exposure = track(data.levels, 'levels', [0, 0, 0, 0], [1, 1, 1, 1]);
  if (!('reprise' in data) || typeof data.reprise !== 'number' || !Number.isFinite(data.reprise)) {
    throw Error('Expected a duet reprise beat');
  }
  return { position, exposure, reprise: data.reprise };
}

export type Duet = ReturnType<typeof compileDuet>;
