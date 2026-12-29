import { AMPLITUDE_WINDOW_SECONDS } from '../types';
// Both native and time-stretched playback feed this input. Only the audible
// path runs through the volume fader and effects. Keep the visual path in
// time with the master output and let explicit mute/solo hide individual stems.
export function createVisualBranch(fader: GainNode, latencySeconds: number) {
  const context = fader.context;
  const input = context.createGain(), gate = context.createGain();
  const delay = context.createDelay(.1), analyser = context.createAnalyser();
  const sink = context.createGain();
  analyser.fftSize = 2048;
  delay.delayTime.value = latencySeconds;
  sink.gain.value = 0;
  input.connect(fader);
  input.connect(delay).connect(gate).connect(analyser).connect(sink).connect(context.destination);
  let disposed = false;
  return {
    input, analyser,
    get enabled() { return gate.gain.value > 0; },
    set enabled(value: boolean) { gate.gain.value = value ? 1 : 0; },
    dispose() {
      if (disposed) return;
      disposed = true;
      input.disconnect(); delay.disconnect(); gate.disconnect();
      // Stereo Bloom owns a separate output and may unmount after the player.
      analyser.disconnect(sink); sink.disconnect();
    },
  };
}

// Arrays belong to their analyser, so switching views does not allocate each frame.
const byteBuffers = new WeakMap<AnalyserNode, Map<number, Uint8Array<ArrayBuffer>>>();
const floatBuffers = new WeakMap<AnalyserNode, Float32Array<ArrayBuffer>>();
export function analysisBytes(analyser: AnalyserNode, length: number) {
  let buffers = byteBuffers.get(analyser);
  if (!buffers) { buffers = new Map(); byteBuffers.set(analyser, buffers); }
  let buffer = buffers.get(length);
  if (!buffer) { buffer = new Uint8Array(length); buffers.set(length, buffer); }
  return buffer;
}
export function waveform(analyser: AnalyserNode) {
  let buffer = floatBuffers.get(analyser);
  if (!buffer || buffer.length !== analyser.fftSize) { buffer = new Float32Array(analyser.fftSize); floatBuffers.set(analyser, buffer); }
  analyser.getFloatTimeDomainData(buffer);
  return buffer;
}
export function signalRms(samples: Float32Array) {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / Math.max(1, samples.length));
}
export function frequencyBin(hz: number, sampleRate: number, fftSize: number) {
  return Math.max(0, Math.min(fftSize / 2 - 1, Math.round(hz * fftSize / sampleRate)));
}
export function bandLevel(analyser: AnalyserNode, low: number, high: number) {
  const data = analysisBytes(analyser, analyser.frequencyBinCount);
  analyser.getByteFrequencyData(data);
  const start = frequencyBin(low, analyser.context.sampleRate, analyser.fftSize);
  const end = Math.max(start, frequencyBin(high, analyser.context.sampleRate, analyser.fftSize));
  let sum = 0;
  for (let i = start; i <= end; i++) sum += data[i] / 255;
  return sum / (end - start + 1);
}
export function stereoPoint(left: number, right: number) {
  return { side: (left - right) / 2, mid: (left + right) / 2 };
}
export type StereoTap = { left: AnalyserNode; right: AnalyserNode; dispose: () => void };
export function createStereoTap(source: AudioNode): StereoTap {
  const context = source.context, splitter = context.createChannelSplitter(2);
  const left = context.createAnalyser(), right = context.createAnalyser();
  left.fftSize = right.fftSize = 1024;
  // A silent destination keeps both analysis branches live without doubling audio.
  const sink = context.createGain(); sink.gain.value = 0;
  source.connect(splitter); splitter.connect(left, 0); splitter.connect(right, 1);
  left.connect(sink); right.connect(sink); sink.connect(context.destination);
  let disposed = false;
  return {
    left, right,
    dispose() {
      if (disposed) return;
      disposed = true;
      source.disconnect(splitter);
      splitter.disconnect(); left.disconnect(); right.disconnect(); sink.disconnect();
    },
  };
}

// A fixed reference per decoded stem preserves source dynamics.
// Reuse the ribbon's 50 ms RMS windows. Ignore gaps and isolated peaks.
const visualGains = new WeakMap<AnalyserNode, number>();
export function calibrateVisuals(analyser: AnalyserNode, envelope: readonly number[]) {
  const bins = new Uint32Array(512);
  let active = 0;
  for (const value of envelope) {
    if (!(value > .002)) continue;
    bins[Math.min(511, Math.round(value * 1024))]++;
    active++;
  }
  let remaining = Math.ceil(active * .96), index = 0;
  while (index < 511 && remaining > bins[index]) remaining -= bins[index++];
  // Never stretch a nearly silent stem to fill the range.
  const reference = index / 1024;
  const gain = active < 8 ? 1 : Math.max(.85, Math.min(3.5, .18 / Math.max(.01, reference)));
  visualGains.set(analyser, gain);
  return gain;
}

// The mono analyser can cancel out-of-phase bass. Interpolate the existing
// stereo RMS windows at their midpoints, using song time even between scenes.
export function stereoEnvelopeAt(envelope: readonly number[] | undefined, time: number) {
  if (!envelope?.length || time < 0 || time >= envelope.length * AMPLITUDE_WINDOW_SECONDS) return 0;
  const position = Math.max(0, time / AMPLITUDE_WINDOW_SECONDS - .5);
  const index = Math.floor(position), a = envelope[index];
  return a + ((envelope[index+1] ?? a) - a) * (position - index);
}

export function visualRms(analyser: AnalyserNode, samples: Float32Array, stereoRms = 0) {
  const rms = Math.max(stereoRms, signalRms(samples));
  const gain = visualGains.get(analyser);
  if (gain === undefined) return rms;
  const u = Math.max(0, Math.min(1, (rms - .0005) / .003));
  return rms * gain * u * u * (3 - 2 * u);
}
