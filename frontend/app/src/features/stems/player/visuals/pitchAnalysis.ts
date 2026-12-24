/** Shared periodicity estimate for the pitch ribbon and harmonizer. Each instance reuses its scratch buffers. */
export const pitchWindowSize = (rate: number) =>
  Math.min(16384, Math.max(2048, 2 ** Math.ceil(Math.log2(rate * 0.085))));
export class PitchEstimator {
  private samples = new Float64Array(2048);
  private difference = new Float64Array(512);
  estimate(input: Float32Array, sampleRate: number, vocal = false): number | null {
    // Averaging before decimation reduces high-harmonic aliases. ~12 kHz is
    // sufficient for the register of melodic fundamentals, at bounded cost.
    const stride = Math.max(1, Math.floor(sampleRate / 12000));
    const rate = sampleRate / stride,
      count = Math.min(this.samples.length, Math.floor(input.length / stride));
    const maxLag = Math.min(this.difference.length - 2, Math.ceil(rate / (vocal ? 60 : 30)) + 1, Math.floor(count / 2));
    // Search short periods too, so high tones fall back instead of aliasing
    // to a lower octave inside the supported fundamental range.
    const minLag = 2;
    if (maxLag <= minLag) return null;
    let filtered = 0;
    let energy = 0,
      mean = 0;
    for (let i = 0; i < count; i++) {
      let sum = 0;
      for (let j = 0; j < stride; j++) sum += input[i * stride + j];
      // Reduce sibilance before estimating the repetition rate of a voice.
      if (vocal) filtered += (sum / stride - filtered) * 0.32;
      const value = vocal ? filtered : sum / stride;
      if (!Number.isFinite(value)) return null;
      this.samples[i] = value;
      mean += value;
      energy += value * value;
    }
    if (energy / count - (mean / count) ** 2 < 1e-8) return null;
    // Center both halves of the comparison on the displayed instant. The
    // previous fixed start biased short periods towards the preceding note.
    const window = Math.min(count - maxLag, Math.round(rate * 0.04));
    let cumulative = 0;
    this.difference[0] = 1;
    for (let period = 1; period <= maxLag; period++) {
      const start = Math.floor((count - window - period) / 2);
      let difference = 0;
      for (let i = start; i < start + window; i++) {
        const delta = this.samples[i] - this.samples[i + period];
        difference += delta * delta;
      }
      cumulative += difference;
      this.difference[period] = cumulative > 0 ? (difference * period) / cumulative : 1;

      // YIN's first convincing minimum. Stop as soon as its right edge is known.
      const lag = period - 1;
      if (lag < minLag) continue;
      const left = this.difference[lag - 1],
        mid = this.difference[lag],
        right = this.difference[lag + 1];
      if (mid >= (vocal ? 0.24 : 0.15) || mid > left || mid > right) continue;
      if (lag === minLag) return null;
      const curvature = left - 2 * mid + right;
      const offset = curvature > 1e-12 ? Math.max(-0.5, Math.min(0.5, (left - right) / (2 * curvature))) : 0;
      let hz = rate / (lag + offset);
      // A strong second harmonic can make half a vocal cycle look periodic.
      // Check just the doubled period, with fractional sample alignment so
      // integer rounding alone cannot make a pure tone drop an octave.
      if (vocal && hz >= 120 && hz <= 1600 && mid > 0.02) {
        const errorAt = (length: number) => {
          const whole = Math.floor(length),
            fraction = length - whole;
          const begin = Math.floor((count - window - length) / 2);
          let error = 0;
          for (let j = begin; j < begin + window; j++) {
            const other = this.samples[j + whole] * (1 - fraction) + this.samples[j + whole + 1] * fraction;
            error += (this.samples[j] - other) ** 2;
          }
          return error;
        };
        const length = lag + offset;
        const error = errorAt(length);
        if (error > ((energy * window) / count) * 0.025 && errorAt(2 * length) < error * 0.4) hz *= 0.5;
      }
      return hz >= 30 && hz <= 1600 ? hz : null;
    }
    return null;
  }
}
