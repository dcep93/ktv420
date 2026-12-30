import { HarmonicSpectrum, type SpectrumFrame } from '../harmony/spectrum';
import { melodyStep } from './leadFilter';

// A candidate needs support from the same series of partials. In particular,
// two unrelated peaks must not turn into an invented low common divisor.
function dominant(frame: SpectrumFrame, previous: number) {
  if (frame.rms < 1e-5 || frame.flatness > .32) return 0;
  const peaks = frame.peaks.sort((a,b) => b.magnitude - a.magnitude).slice(0, 16);
  let best = 0, score = 0;
  for (const peak of peaks.slice(0, 8)) {
    for (let divisor = 1; divisor <= 5; divisor++) {
      const hz = peak.frequency / divisor;
      if (hz < 65 || hz > 1100) continue;
      let weight = 0, weightedHz = 0, fundamental = 0, count = 0;
      for (const p of peaks) {
        const k = Math.round(p.frequency / hz);
        if (k < 1 || k > 12 || Math.abs(p.frequency - k * hz) > Math.min(.2 * hz, 6 + p.frequency * .015)) continue;
        const power = p.magnitude ** 2;
        if (k === 1) fundamental = power;
        weight += power;
        weightedHz += p.frequency / k * power;
        count++;
      }
      if (!fundamental && count < 3) continue;
      // Favour a coherent vocal even when a vowel emphasizes its overtones.
      // A small continuity bonus prevents rapid switching during near ties.
      const value = (weight + .12 * fundamental) * (fundamental ? 1 : .85) *
        (Math.abs(previous - hz) < .06 * hz ? 1.18 : 1);
      if (value > score) { score = value; best = weightedHz / weight; }
    }
  }
  return best;
}

export class LeadAnalysis {
  private spectrum: HarmonicSpectrum;
  private stride: number;
  private rate: number;
  private previous = 0;
  readonly margin: number;
  constructor(rate: number) {
    this.rate = rate;
    this.stride = Math.max(1, Math.round(rate / 8000));
    this.spectrum = new HarmonicSpectrum(rate / this.stride, 512);
    this.margin = this.spectrum.size / 2 * this.stride;
  }

  // Copy only the margin around each chunk. Combine stereo powers after
  // transforming, so a wide or out-of-phase lead cannot disappear in mono.
  analyze(channels: Float32Array[], start: number, first: number, count: number) {
    const windows = channels.map(() => new Float32Array(this.spectrum.size));
    const result = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const offset = Math.round((first + i) * melodyStep * this.rate) - start - this.margin;
      for (let c = 0; c < windows.length; c++) {
        const window = windows[c], source = channels[c];
        for (let j = 0, k = offset; j < window.length; j++) {
          let sum = 0;
          for (let n = 0; n < this.stride; n++, k++) sum += source[k] ?? 0;
          window[j] = sum / this.stride;
        }
      }
      result[i] = this.previous = dominant(this.spectrum.analyze(windows), this.previous);
    }
    return result;
  }
}
