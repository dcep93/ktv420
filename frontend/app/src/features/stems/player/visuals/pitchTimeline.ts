import { fft, getHannWindow } from '../../../local/inference/fft';
import { AMPLITUDE_WINDOW_SECONDS } from '../types';
import { PitchEstimator, pitchWindowSize } from './pitchAnalysis';
import { spectralHue } from './timeRibbon';

export const PITCH_STEP = AMPLITUDE_WINDOW_SECONDS;
export const PITCH_CHUNK_SECONDS = 10;
// Include the adjacent frames and the centered analysis window across chunks.
export const PITCH_MARGIN_SECONDS = 0.4;
export type PitchSamples = { pitches: Float32Array; levels: Float32Array; hues: Float32Array };
export type PitchTimeline = PitchSamples & { revision: number; ready: Uint8Array; failed: boolean };
export type PitchChunkInput = {
  channels: Float32Array[];
  sampleRate: number;
  startFrame: number;
  first: number;
  count: number;
};

/** Centered source windows: no causal smoothing or live analyser delay. */
export function analyzePitchChunk({ channels, sampleRate, startFrame, first, count }: PitchChunkInput): PitchSamples {
  const windowSize = pitchWindowSize(sampleRate),
    window = new Float32Array(windowSize);
  const fftSize = 2048,
    frame = new Float32Array(fftSize),
    real = new Float32Array(fftSize),
    imag = new Float32Array(fftSize);
  const colors = new Uint8Array(fftSize / 2),
    hann = getHannWindow(fftSize);
  const padding = 2,
    size = count + padding * 2;
  const estimator = new PitchEstimator(),
    rawPitch = new Float32Array(size).fill(NaN);
  const rawLevel = new Float32Array(size),
    rawHue = new Float32Array(size);
  const halfLevel = Math.round(sampleRate * 0.01);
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
    for (let j = 0; j < windowSize; j++) window[j] = selected[center + j - windowSize / 2] ?? 0;
    for (let j = 0; j < fftSize; j++) frame[j] = (selected[center + j - fftSize / 2] ?? 0) * hann[j];
    fft(real, imag, frame, fftSize);
    for (let j = 0; j < colors.length; j++) {
      const power = (real[j] ** 2 + imag[j] ** 2) / (fftSize * fftSize);
      const db = 10 * Math.log10(Math.max(1e-20, power));
      colors[j] = Math.round(Math.max(0, Math.min(255, ((db + 100) / 70) * 255)));
    }
    const fundamental = estimator.estimate(window, sampleRate);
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
    hues[k] =
      rawLevel[center - 1] > 0.0015 && rawLevel[center + 1] > 0.0015
        ? (rawHue[center - 1] + 2 * rawHue[center] + rawHue[center + 1]) / 4
        : rawHue[center];
  }
  return { pitches, levels, hues };
}
