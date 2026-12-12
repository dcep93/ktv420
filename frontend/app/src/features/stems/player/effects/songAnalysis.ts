import { fft, getHannWindow } from '../../../local/inference/fft';
import { fallbackMusic, type SongMusic } from './music';

export type MusicSample = { rate: number; rhythm: Float32Array; notes: Float32Array };

/** Limit copying and analysis to 36 s regardless of track length. Average before decimation. */
export function sampleMusic(sampleRate: number, rhythm: Float32Array[], notes: Float32Array[]): MusicSample {
  const stride = Math.max(1, Math.round(sampleRate / 11025)),
    rate = sampleRate / stride;
  const frames = Math.min(...rhythm.concat(notes).map((channel) => channel.length));
  const parts = frames > sampleRate * 36 ? 3 : 1;
  const count = parts === 1 ? Math.floor(frames / stride) : Math.floor(12 * rate);
  function sample(channels: Float32Array[]) {
    const mono = new Float32Array(parts * count);
    for (let p = 0; p < parts; p++) {
      const start = Math.floor(((p + 0.5) * frames) / parts - (count * stride) / 2);
      for (const channel of channels) {
        let pos = start;
        for (let i = 0; i < count; i++) {
          let sum = 0;
          for (let j = 0; j < stride; j++) sum += channel[pos++];
          mono[p * count + i] += sum / (channels.length * stride);
        }
      }
    }
    return mono;
  }
  const beat = sample(rhythm);
  return { rate, rhythm: beat, notes: rhythm === notes ? beat : sample(notes) };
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

function estimateKey(samples: Float32Array, rate: number) {
  const size = 4096,
    window = getHannWindow(size),
    chroma = new Float64Array(12);
  const frame = new Float32Array(size),
    real = new Float32Array(size),
    imag = new Float32Array(size);
  const magnitude = new Float64Array(size / 2);
  for (let start = 0; start + size <= samples.length; start += size / 2) {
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
      chroma[note % 12] += Math.sqrt(b) * (1 - Math.abs(note - midi)) * (frequency < 160 ? 1.35 : 1);
    }
  }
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

export function analyzeMusic({ rate, rhythm, notes }: MusicSample): SongMusic {
  return { bpm: pulse(rhythm, rate), ...estimateKey(notes, rate) };
}
