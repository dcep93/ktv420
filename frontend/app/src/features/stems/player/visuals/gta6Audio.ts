import { analysisBytes, frequencyBin, visualRms, waveform } from './analysis';
import { stemRole, type StemVoice } from './stemScene';

const roles = ['drums', 'bass', 'vocals', 'other'] as const;
type Role = typeof roles[number];
const emptyLevels = (): Record<Role, number> => ({ drums: 0, bass: 0, vocals: 0, other: 0 });
export const GTA6_OTHER_BANDS = [[100, 300], [300, 800], [800, 2000], [2000, 5000], [5000, 10000]] as const;
const WAVE_SAMPLES = 48;
const MAX_HITS = 8;
const PHRASE_SAMPLES = 96;
function hitHistory() {
  return { times: new Float64Array(MAX_HITS), strengths: new Float32Array(MAX_HITS), count: 0, last: -Infinity };
}
export type Gta6HitHistory = ReturnType<typeof hitHistory>;
export function createGta6AudioState() {
  return {
    levels: emptyLevels(), targets: emptyLevels(), previous: emptyLevels(),
    otherBands: new Float32Array(5), bandTargets: new Float32Array(5),
    vocalSamples: new Float32Array(WAVE_SAMPLES), waveTargets: new Float32Array(WAVE_SAMPLES),
    vocalHistory: new Float32Array(PHRASE_SAMPLES), vocalHead: 0, vocalTick: -1,
    drumHits: hitHistory(), bassHits: hitHistory(), lastTime: -1, effectTime: 0,
  };
}
export type Gta6AudioFrame = ReturnType<typeof createGta6AudioState>;

/** Fixed absolute sensitivity: no running maximum or per-track normalization. */
function sensitivity(rms: number) {
  // Preserve musical contrast: low-level separation bleed must not keep every
  // layer lit, and ordinary notes need room to grow before the curve saturates.
  return Math.pow(1 - Math.exp(-8 * Math.max(0, rms)), 1.25);
}

/** Recent vocal phrases travel along the roadside, newest nearest the car. */
export function gta6VocalPhrase(audio: Gta6AudioFrame, age: number) {
  const offset = Math.max(0, Math.min(PHRASE_SAMPLES - 1, age * 30));
  const whole = Math.floor(offset), fraction = offset - whole;
  const at = (back: number) => audio.vocalHistory[(audio.vocalHead - back + PHRASE_SAMPLES) % PHRASE_SAMPLES];
  return at(whole) * (1 - fraction) + at(Math.min(PHRASE_SAMPLES - 1, whole + 1)) * fraction;
}
function spectrumBand(data: Uint8Array, analyser: AnalyserNode, low: number, high: number) {
  const start = frequencyBin(low, analyser.context.sampleRate, analyser.fftSize);
  const end = Math.max(start, frequencyBin(high, analyser.context.sampleRate, analyser.fftSize));
  let power = 0, peak = 0;
  for (let i = start; i <= end; i++) {
    const value = data[i] / 255;
    power += value * value; peak = Math.max(peak, value);
  }
  // A narrow note remains visible even in a wide high-frequency band. The mean
  // still rewards broad spectral density; neither term uses adaptive scaling.
  return peak * .65 + Math.sqrt(power / (end - start + 1)) * .35;
}
function addWave(target: Float32Array, samples: Float32Array, sampleRate: number) {
  // Trigger on a rising crossing, then retain a fixed 12ms window. This makes
  // waveform shape stable without normalizing away the user's fader position.
  const span = Math.max(1, Math.min(samples.length / 2, sampleRate * .012));
  let start = 0;
  for (let i = 1; i < samples.length - span; i++) {
    if (samples[i - 1] <= 0 && samples[i] > 0) { start = i; break; }
  }
  for (let i = 0; i < target.length; i++) {
    const position = start + i / (target.length - 1) * (span - 1);
    const left = Math.floor(position), fraction = position - left;
    const sample = samples[left] * (1 - fraction) + samples[Math.min(samples.length - 1, left + 1)] * fraction;
    target[i] += Math.tanh(sample * 5);
  }
}
function clearHits(hits: Gta6HitHistory) {
  hits.count = 0; hits.last = -Infinity;
  hits.times.fill(0); hits.strengths.fill(0);
}
function updateHits(hits: Gta6HitHistory, time: number, onset: number, lifetime: number, interval: number, emit: boolean) {
  let count = 0;
  for (let i = 0; i < hits.count; i++) {
    if (time - hits.times[i] < lifetime) {
      hits.times[count] = hits.times[i]; hits.strengths[count] = hits.strengths[i]; count++;
    }
  }
  hits.count = count;
  if (!emit || onset < .055 || time - hits.last < interval) return;
  if (hits.count === MAX_HITS) {
    hits.times.copyWithin(0, 1); hits.strengths.copyWithin(0, 1); hits.count--;
  }
  hits.times[hits.count] = time;
  hits.strengths[hits.count++] = Math.min(1, onset * 2);
  hits.last = time;
}
export function updateGta6Audio(state: Gta6AudioFrame, voices: readonly StemVoice[], time: number, playing: boolean) {
  const reset = state.lastTime < 0 || time < state.lastTime || time - state.lastTime > .5;
  const dt = reset ? 0 : Math.max(0, Math.min(.1, time - state.lastTime));
  if (reset) {
    clearHits(state.drumHits); clearHits(state.bassHits); state.effectTime = 0;
    state.vocalSamples.fill(0); state.otherBands.fill(0);
    state.vocalHistory.fill(0); state.vocalHead = 0; state.vocalTick = -1;
    for (const role of roles) { state.levels[role] = 0; state.previous[role] = 0; }
  }
  state.lastTime = time;
  const enabled = (role: Role) => voices.some(voice => voice.audible && (voice.input || stemRole(voice.name, voice.input) === role));
  if (!playing && !reset) {
    for (const role of roles) if (!enabled(role)) state.levels[role] = state.targets[role] = state.previous[role] = 0;
    if (!enabled('drums')) clearHits(state.drumHits);
    if (!enabled('bass')) clearHits(state.bassHits);
    if (!enabled('vocals')) { state.vocalSamples.fill(0); state.vocalHistory.fill(0); }
    if (!enabled('other')) state.otherBands.fill(0);
    return state;
  }
  if (playing) state.effectTime += dt;
  for (const role of roles) state.targets[role] = 0;
  state.bandTargets.fill(0); state.waveTargets.fill(0);
  for (const voice of voices) {
    if (!voice.audible) continue;
    const role = stemRole(voice.name, voice.input), samples = waveform(voice.analyser);
    const energy = sensitivity(visualRms(voice.analyser, samples));
    if (energy === 0) continue;
    const composite = role === 'original';
    const data = analysisBytes(voice.analyser, voice.analyser.frequencyBinCount);
    if (role === 'bass' || role === 'other' || composite) voice.analyser.getByteFrequencyData(data);
    if (role === 'drums' || composite) state.targets.drums += energy * (composite ? .8 : 1);
    if (role === 'bass' || composite) state.targets.bass += energy * (.45 + .55 * spectrumBand(data, voice.analyser, 30, 250));
    if (role === 'vocals' || composite) {
      state.targets.vocals += energy;
      addWave(state.waveTargets, samples, voice.analyser.context.sampleRate);
    }
    if (role === 'other' || composite) {
      state.targets.other += energy;
      GTA6_OTHER_BANDS.forEach(([low, high], i) => {
        // FFT is log-scaled; absolute RMS gates every independent broad band.
        state.bandTargets[i] += energy * spectrumBand(data, voice.analyser, low, high);
      });
    }
  }
  for (const role of roles) {
    const target = Math.min(1, state.targets[role]); state.targets[role] = target;
    const attack = role === 'drums' ? 40 : role === 'bass' ? 16 : 12;
    const release = role === 'drums' ? 19 : role === 'bass' ? 4 : 6;
    const blend = reset ? 1 : 1 - Math.exp(-dt * (target > state.levels[role] ? attack : release));
    state.levels[role] = !enabled(role) ? 0 : state.levels[role] + (target - state.levels[role]) * blend;
  }
  for (let i = 0; i < state.otherBands.length; i++) {
    const target = Math.min(1, state.bandTargets[i]);
    const blend = reset ? 1 : 1 - Math.exp(-dt * (target > state.otherBands[i] ? 15 : 6));
    state.otherBands[i] = !enabled('other') ? 0 : state.otherBands[i] + (target - state.otherBands[i]) * blend;
  }
  for (let i = 0; i < state.vocalSamples.length; i++) {
    const target = Math.max(-1, Math.min(1, state.waveTargets[i]));
    state.vocalSamples[i] = !enabled('vocals') ? 0 : state.vocalSamples[i] + (target - state.vocalSamples[i]) * (reset ? 1 : 1 - Math.exp(-dt * 36));
  }
  const tick = Math.floor(time * 30);
  if (!enabled('vocals')) state.vocalHistory.fill(0);
  if (tick !== state.vocalTick) {
    const steps = state.vocalTick < 0 ? 1 : Math.min(PHRASE_SAMPLES, Math.max(1, tick - state.vocalTick));
    for (let i = 0; i < steps; i++) {
      state.vocalHead = (state.vocalHead + 1) % PHRASE_SAMPLES;
      state.vocalHistory[state.vocalHead] = state.levels.vocals;
    }
    state.vocalTick = tick;
  }
  if (!enabled('drums')) clearHits(state.drumHits);
  else updateHits(state.drumHits, state.effectTime, state.targets.drums - state.previous.drums, .65, .12, playing && !reset && dt > 0);
  if (!enabled('bass')) clearHits(state.bassHits);
  else updateHits(state.bassHits, state.effectTime, state.targets.bass - state.previous.bass, 1.4, .22, playing && !reset && dt > 0);
  for (const role of roles) state.previous[role] = state.targets[role];
  return state;
}
