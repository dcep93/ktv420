import { fft, getHannWindow } from '../../../local/inference/fft';
import { fallbackMusic, type SongMusic, type KeyChange } from './music';

export type MusicSample = { rate: number; rhythm: Float32Array; notes: Float32Array; step: number };
const size = 4096;
const minSection = 10;
export const minModulationDuration = 2 * minSection;

/** Keep continuous excerpts for tempo. For key, distribute short FFT windows
 * over the entire track, including the outro. Never copy the entire recording. */
export function sampleMusic(sampleRate: number, rhythm: Float32Array[], notes: Float32Array[]): MusicSample {
  const stride = Math.max(1, Math.round(sampleRate / 11025)),
    rate = sampleRate / stride;
  const frames = Math.min(...rhythm.concat(notes).map((channel) => channel.length));
  const parts = frames > sampleRate * 36 ? 3 : 1;
  const count = parts === 1 ? Math.floor(frames / stride) : Math.floor(12 * rate);
  function sample(channels: Float32Array[], sections: number, length: number) {
    const mono = new Float32Array(sections * length);
    for (let p = 0; p < sections; p++) {
      const start = Math.floor(((p + 0.5) * frames) / sections - (length * stride) / 2);
      for (const channel of channels) {
        let pos = start;
        for (let i = 0; i < length; i++) {
          let sum = 0;
          for (let j = 0; j < stride; j++) sum += channel[pos++];
          mono[p * length + i] += sum / (channels.length * stride);
        }
      }
    }
    return mono;
  }
  const duration = frames / sampleRate;
  const windows = Math.min(480, Math.ceil(duration / .75), Math.floor(frames / (size * stride)));
  return { rate, rhythm: sample(rhythm, parts, count), notes: sample(notes, windows, size), step: windows ? duration / windows : 0 };
}

// Autocorrelate positive energy changes at 5 ms resolution. Checking several
// multiples helps distinguish a strong backbeat from the underlying pulse.
function pulse(samples: Float32Array, rate: number) {
  const hop = Math.round(rate * 0.005),
    hz = rate / hop;
  const onsets = new Float64Array(Math.floor(samples.length / hop));
  let previous = 0,
    energy = 0;
  for (let i = 0; i < onsets.length; i++) {
    let sum = 0;
    for (let j = 0; j < hop; j++) sum += samples[i * hop + j] ** 2;
    const volume = Math.log1p((1000 * sum) / hop);
    onsets[i] = Math.max(0, volume - previous);
    energy += onsets[i] ** 2;
    previous = volume;
  }
  if (energy < 1e-6 || onsets.length < hz * 2) return fallbackMusic.bpm;
  const corr = new Float64Array(Math.ceil(hz * 4) + 3);
  for (let lag = 1; lag < corr.length; lag++) {
    let sum = 0;
    for (let i = lag; i < onsets.length; i++) sum += onsets[i] * onsets[i - lag];
    corr[lag] = sum / energy;
  }
  const score = (lag: number) => {
    const k = Math.floor(lag),
      f = lag - k;
    return corr[k] * (1 - f) + corr[k + 1] * f;
  };
  let best = 0.025,
    tempo = fallbackMusic.bpm;
  for (let i = 600; i <= 1900; i++) {
    const bpm = i / 10,
      lag = (60 * hz) / bpm;
    const value =
      (score(lag) + 0.68 * score(2 * lag) + 0.45 * score(3 * lag) + 0.36 * score(4 * lag)) *
      Math.exp(-0.48 * Math.log2(bpm / 112) ** 2);
    if (value > best) {
      best = value;
      tempo = bpm;
    }
  }
  return Math.abs(tempo - Math.round(tempo)) < 0.25 ? Math.round(tempo) : tempo;
}

const major = [1, -0.55, 0.15, -0.5, 0.72, 0.25, -0.55, 0.8, -0.55, 0.2, -0.5, 0.1];
const minor = [1, -0.55, 0.15, 0.72, -0.5, 0.25, -0.55, 0.8, 0.2, -0.55, 0.1, -0.5];

function pitchProfile(samples: Float32Array, rate: number, step: number) {
  const window = getHannWindow(size);
  const chroma = new Float64Array(12);
  const profiles: Float64Array[] = [];
  const frame = new Float32Array(size),
    real = new Float32Array(size),
    imag = new Float32Array(size);
  const magnitude = new Float64Array(size / 2);
  for (let start = 0; start + size <= samples.length; start += size) {
    const local = new Float64Array(12);
    for (let i = 0; i < size; i++) frame[i] = samples[start + i] * window[i];
    fft(real, imag, frame, size);
    for (let k = 0; k < magnitude.length; k++) magnitude[k] = Math.hypot(real[k], imag[k]);
    for (let k = Math.ceil((47 * size) / rate); k < (1500 * size) / rate; k++) {
      const a = magnitude[k - 1],
        b = magnitude[k],
        c = magnitude[k + 1];
      if (b <= a || b <= c || b < 0.001) continue;
      const frequency = ((k + (0.5 * (a - c)) / (a - 2 * b + c)) * rate) / size;
      const midi = 69 + 12 * Math.log2(frequency / 440);
      const note = Math.round(midi);
      local[note % 12] += Math.sqrt(b) * (1 - Math.abs(note - midi)) * (frequency < 160 ? 1.35 : 1);
    }
    for (let i = 0; i < 12; i++) chroma[i] += local[i];
    profiles.push(local);
  }
  const key = estimateKey(chroma);
  if (profiles.length * step < minModulationDuration) return key;
  return { ...key, keyChanges: sectionKeys(profiles, step) };
}

function estimateKey(chroma: Float64Array) {
  let best = 0,
    tonic = 0,
    isMinor = false;
  for (const profile of [major, minor])
    for (let root = 0; root < 12; root++) {
      let score = 0;
      for (let i = 0; i < 12; i++) score += chroma[(root + i) % 12] * profile[i];
      if (score > best) {
        best = score;
        tonic = root;
        isMinor = profile === minor;
      }
    }
  return { tonic, minor: isMinor };
}

// Favor the scale that accounts for the notes, using the tonic and chord
// tones to distinguish overlapping scales. Relative major/minor share a scale.
const keys = [major, minor].flatMap(profile => profile.map((_, tonic) => ({
  tonic, minor: profile === minor,
  weights: profile.map((_, note) => {
    const match = profile[(note + 12 - tonic) % 12];
    return (match > 0 ? 1 : 0) + .24 * match;
  }),
})));

function sectionKeys(profiles: Float64Array[], step: number): KeyChange[] {
  const n = profiles.length;
  const minimum = Math.max(3, Math.ceil(minSection / step));
  const penalty = 2 / Math.min(step, 1.5);
  const totals = [new Float64Array(keys.length)];
  for (const profile of profiles) {
    // A loud chorus shouldn't outweigh an equally long quiet verse. An
    // isolated bass note can't establish a new key by itself.
    const sum = profile.reduce((a, b) => a + b, 0);
    const next = totals[totals.length - 1].slice();
    if (sum > 0 && Math.max(...profile) < .85 * sum) {
      for (let k = 0; k < keys.length; k++) {
        for (let j = 0; j < 12; j++) next[k] += profile[j] / sum * keys[k].weights[j];
      }
    }
    totals.push(next);
  }

  // Each candidate key keeps its best eligible starting point. Subtract
  // its cumulative score there so extending a section costs constant time.
  const scores = new Float64Array(n + 1).fill(-Infinity);
  const previous = new Uint16Array(n + 1);
  const selected = new Uint8Array(n + 1);
  const starts = new Uint16Array(keys.length);
  const offsets = new Float64Array(keys.length);
  for (let end = minimum; end <= n; end++) {
    const start = end - minimum;
    for (let k = 0; k < keys.length; k++) {
      const candidate = scores[start] - totals[start][k] - penalty;
      if (candidate > offsets[k]) {
        starts[k] = start;
        offsets[k] = candidate;
      }
      const score = offsets[k] + totals[end][k];
      if (score > scores[end]) {
        scores[end] = score;
        previous[end] = starts[k];
        selected[end] = k;
      }
    }
  }
  if (!previous[n]) return [];
  const changes: KeyChange[] = [];
  for (let end = n; end > 0; end = previous[end]) {
    const start = previous[end];
    const { tonic, minor } = keys[selected[end]];
    // Relative keys give the same harmony intervals. Keep one entry.
    const next = changes[0];
    if (next && (next.tonic + (next.minor ? 3 : 0)) % 12 === (tonic + (minor ? 3 : 0)) % 12) changes.shift();
    changes.unshift({ time: start * step, tonic, minor });
  }
  return changes.length > 1 ? changes : [];
}

export function analyzeMusic({ rate, rhythm, notes, step }: MusicSample): SongMusic {
  return { bpm: pulse(rhythm, rate), ...pitchProfile(notes, rate, step) };
}
