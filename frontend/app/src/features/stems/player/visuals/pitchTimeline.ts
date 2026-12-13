import { fft, getHannWindow } from '../../../local/inference/fft';
import { chordTones, sustainedTones, tonalPeaks, vocalPitch } from './pitchSpectrum';
import type { StemRole } from './stemScene';
import { PitchEstimator, pitchWindowSize } from './pitchAnalysis';
import { spectralHue } from './timeRibbon';

export const PITCH_STEP = 0.025;
export const PITCH_CHUNK_SECONDS = 10;
// Include the adjacent frames and the centered analysis window across chunks.
export const PITCH_MARGIN_SECONDS = 0.4;
export type PitchSamples = {
  pitches: Float32Array;
  levels: Float32Array;
  hues: Float32Array;
  harmony?: Float32Array[];
  drums?: Float32Array[];
};
export type PitchTimeline = PitchSamples & { revision: number; ready: Uint8Array; failed: boolean };
export type PitchChunkInput = {
  role?: StemRole;
  channels: Float32Array[];
  sampleRate: number;
  startFrame: number;
  first: number;
  count: number;
};

export function pitchLayers(role: StemRole | undefined, size: number) {
  if (role === 'drums') return { drums: Array.from({ length: 3 }, () => new Float32Array(size)) };
  if (role === 'other') return { harmony: Array.from({ length: 2 }, () => new Float32Array(size).fill(NaN)) };
  return {};
}

/** Centered source windows without causal smoothing or live analyser delay. */
export function analyzePitchChunk({
  role,
  channels,
  sampleRate,
  startFrame,
  first,
  count,
}: PitchChunkInput): PitchSamples {
  const windowSize = pitchWindowSize(sampleRate),
    window = new Float32Array(windowSize);
  const { drums, harmony } = pitchLayers(role, count);
  const fftSize = harmony || sampleRate > 64000 ? 4096 : 2048,
    power = new Float32Array(fftSize / 2),
    frame = new Float32Array(fftSize),
    real = new Float32Array(fftSize),
    imag = new Float32Array(fftSize);
  const colors = new Uint8Array(fftSize / 2),
    hann = getHannWindow(fftSize);
  const padding = 4,
    size = count + padding * 2;
  const chords = harmony ? Array.from({ length: size }, (): number[] => []) : undefined;
  const estimator = new PitchEstimator(),
    rawPitch = new Float32Array(size).fill(NaN);
  const rawLevel = new Float32Array(size),
    rawHue = new Float32Array(size);
  const halfLevel = Math.ceil((sampleRate * PITCH_STEP) / 2);
  const binHz = sampleRate / fftSize;
  for (let k = 0; k < size; k++) {
    const index = first + k - padding,
      center = Math.round(index * PITCH_STEP * sampleRate) - startFrame;
    let selected = channels[0],
      level = 0;
    // Do not cancel a wide/anti-phase stereo signal by averaging its channels.
    for (const channel of channels) {
      let energy = 0;
      for (let j = center - halfLevel; j < center + halfLevel; j++) energy += (channel[j] ?? 0) ** 2;
      const rms = Math.sqrt(energy / (halfLevel * 2));
      if (rms > level) {
        level = rms;
        selected = channel;
      }
    }
    rawLevel[k] = level;
    if (index < 0 || level <= 0.0015) continue;
    for (let j = 0; j < fftSize; j++) frame[j] = (selected[center + j - fftSize / 2] ?? 0) * hann[j];
    fft(real, imag, frame, fftSize);
    let total = 0;
    const bands = [0, 0, 0];
    for (let j = 1; j < power.length; j++) {
      const p = real[j] ** 2 + imag[j] ** 2;
      power[j] = p;
      total += p;
      if (drums) {
        const hz = j * binHz;
        bands[hz < 180 ? 0 : hz < 3800 ? 1 : 2] += p;
      } else if (!harmony && j * binHz <= 8000) {
        const db = 10 * Math.log10(Math.max(1e-20, p / (fftSize * fftSize)));
        colors[j] = Math.round(Math.max(0, Math.min(255, ((db + 100) / 70) * 255)));
      }
    }
    if (!total) continue;
    const indexInChunk = k - padding;
    if (drums) {
      if (indexInChunk >= 0 && indexInChunk < count)
        for (let band = 0; band < 3; band++) drums[band][indexInChunk] = level * Math.sqrt(bands[band] / total);
      continue;
    }
    if (chords) {
      chords[k] = chordTones(tonalPeaks(power, binHz, total));
      continue;
    }
    for (let j = 0; j < windowSize; j++) window[j] = selected[center + j - windowSize / 2] ?? 0;
    const periodic = estimator.estimate(window, sampleRate, role === 'vocals');
    const fundamental = role === 'vocals' && periodic === null ? vocalPitch(tonalPeaks(power, binHz, total)) : periodic;
    if (fundamental !== null) rawPitch[k] = Math.log2(fundamental);
    rawHue[k] = spectralHue(colors, sampleRate) ?? 325;
  }
  const pitches = new Float32Array(count),
    levels = rawLevel.slice(padding, count + padding),
    hues = new Float32Array(count);
  for (let k = 0; k < count; k++) {
    const center = k + padding,
      a = rawPitch[center - 1],
      b = rawPitch[center],
      c = rawPitch[center + 1];
    if (chords && harmony) {
      const notes = sustainedTones(chords, rawLevel, center);
      pitches[k] = notes[0] ?? NaN;
      for (let n = 0; n < 2; n++) harmony[n][k] = notes[n + 1] ?? NaN;
      continue;
    }
    // Repair only one uncertain frame between matching pitches. Never
    // propagate a note through silence or smooth a genuine melodic leap.
    const agree = Math.abs(a - c) < 1 / 12;
    const outlier = !Number.isFinite(b) || Math.abs(b - (a + c) / 2) > 0.5;
    pitches[k] = b;
    if (rawLevel[center] > 0.0015) {
      if (agree && outlier) pitches[k] = (a + c) / 2;
      // A centered window overlaps the rest at a phrase edge. Extend a
      // stable note by one active sample only, on its own side of the rest.
      else if (!Number.isFinite(b)) {
        if (rawLevel[center - 1] <= 0.0015 && Math.abs(c - rawPitch[center + 2]) < 1 / 12) pitches[k] = c;
        if (rawLevel[center + 1] <= 0.0015 && Math.abs(a - rawPitch[center - 2]) < 1 / 12) pitches[k] = a;
      }
    }
    if (role === 'vocals' && Number.isFinite(pitches[k])) {
      // Short, unsupported jumps are usually overtones or consonants.
      // Don't average across a slide or replace a sustained octave leap.
      let neighbors = 0;
      for (const direction of [-1, 1]) {
        for (let j = 1; j <= padding; j++) {
          const at = center + direction * j;
          if (rawLevel[at] <= 0.0015) break;
          if (Math.abs(rawPitch[at] - pitches[k]) < 1.75 / 12) neighbors++;
        }
      }
      if (neighbors < 3) pitches[k] = NaN;
    }
    hues[k] =
      rawLevel[center - 1] > 0.0015 && rawLevel[center + 1] > 0.0015
        ? (rawHue[center - 1] + 2 * rawHue[center] + rawHue[center + 1]) / 4
        : rawHue[center];
  }
  return { pitches, levels, hues, drums, harmony };
}
