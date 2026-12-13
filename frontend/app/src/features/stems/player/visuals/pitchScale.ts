import { fft, getHannWindow } from '../../../local/inference/fft';
import { PitchEstimator, pitchWindowSize } from './pitchAnalysis';
import { chordTones, tonalPeaks, vocalPitch } from './pitchSpectrum';
import type { StemRole } from './stemScene';

// All distances are in octaves. The width is the distance from the median
// at which the slope starts to flatten appreciably.
export type PitchScale = { center: number; width: number };
const defaults = {
  bass: { center: Math.log2(65), width: 0.77 },
  vocals: { center: Math.log2(247), width: 0.9 },
  other: { center: Math.log2(311), width: 1.3 },
};
export function defaultScale(role?: StemRole) {
  return role === 'bass' || role === 'vocals' ? defaults[role] : defaults.other;
}

// Soft compression leaves room for high notes and transposition without
// clipping them or moving the grid. A fifth near the center gets more space.
export function pitchHeight(pitch: number, { center, width }: PitchScale) {
  const d = (pitch - center) / width;
  return 0.5 + (0.5 * d) / Math.cbrt(1 + Math.abs(d) ** 3);
}

export type PitchSource = Pick<AudioBuffer, 'length' | 'sampleRate' | 'numberOfChannels' | 'getChannelData'>;

// Send one small, deterministic survey with the first chunk, regardless of
// the playhead. Stagger the windows so they don't all land on the same beat.
export function sampleRegister(buffer: PitchSource) {
  const size = pitchWindowSize(buffer.sampleRate);
  const count = Math.min(96, Math.floor(buffer.length / size));
  const samples = new Float32Array(count * size);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  for (let i = 0; i < count; i++) {
    const start = Math.floor(((i + ((i * 0.618034) % 1)) * (buffer.length - size)) / count);
    let best = 0;
    for (const channel of channels) {
      let power = 0;
      for (let j = start; j < start + size; j += 17) power += channel[j] ** 2;
      if (power > best) {
        samples.set(channel.subarray(start, start + size), i * size);
        best = power;
      }
    }
  }
  return samples;
}

// Reuse the pitch detector for single lines and include chord tones for Other.
// Sparse or silent stems fall back to the usual register for that instrument.
export function estimateScale(samples: Float32Array, rate: number, role?: StemRole): PitchScale {
  const size = pitchWindowSize(rate);
  const detector = new PitchEstimator();
  const window = getHannWindow(size);
  const frame = new Float32Array(size),
    real = new Float32Array(size),
    imag = new Float32Array(size);
  const power = new Float32Array(size / 2);
  const pitches: number[] = [];
  for (let start = 0; start < samples.length; start += size) {
    const slice = samples.subarray(start, start + size);
    let energy = 0;
    for (const v of slice) energy += v * v;
    if (energy < size * 0.003 ** 2) continue;
    if (role !== 'other') {
      const hz = detector.estimate(slice, rate, role === 'vocals');
      if (hz !== null) pitches.push(Math.log2(hz));
      if (hz !== null || role !== 'vocals') continue;
    }

    for (let i = 0; i < size; i++) frame[i] = slice[i] * window[i];
    fft(real, imag, frame, size);
    let sum = 0;
    for (let i = 1; i < power.length; i++) {
      power[i] = real[i] ** 2 + imag[i] ** 2;
      sum += power[i];
    }
    if (role === 'other') {
      pitches.push(...chordTones(tonalPeaks(power, rate / size, sum, 0.014)).slice(0, 3));
    } else {
      const hz = vocalPitch(tonalPeaks(power, rate / size, sum));
      if (hz !== null) pitches.push(Math.log2(hz));
    }
  }
  if (pitches.length < 6) return defaultScale(role);
  pitches.sort((a, b) => a - b);
  const mid = Math.floor(pitches.length / 2);
  const trim = Math.max(1, Math.floor(pitches.length * 0.05));
  // Exclude the outer tails from the zoom, and cap magnification on a drone
  // so small tuning fluctuations never become large jumps.
  const center = (pitches[mid] + pitches[pitches.length - 1 - mid]) / 2;
  const width = Math.max(0.5, 0.5 * (pitches[pitches.length - 1 - trim] - pitches[trim]));
  return { center, width };
}
