import type { VisualizerInputs } from '../visualizers';
import { analysisBytes } from './analysis';

export function createPatternAudio() {
  return { levels: new Float32Array(3), attacks: new Float32Array(3), previous: new Uint8Array(0),
    lastTime: -1, time: 0, phase: 0, revision: 0, playing: false, sampled: false };
}
export type PatternAudio = ReturnType<typeof createPatternAudio>;

/** Spectral rises, not a beat detector. All animation follows the audio transport. */
export function updatePatternAudio(state: PatternAudio, input: VisualizerInputs) {
  const time = Math.max(0, Number.isFinite(input.currentTime) ? input.currentTime : 0);
  const delta = time - state.lastTime;
  const reset = state.lastTime < 0 || delta < -.15 || delta > .5;
  if (reset) {
    state.levels.fill(0); state.attacks.fill(0); state.previous.fill(0);
    state.phase = 0; state.time = time; state.sampled = false; state.revision++;
  }
  const dt = reset || !state.playing ? 1 / 60 : Math.max(0, delta);
  state.lastTime = time;
  state.playing = input.isPlaying;
  if (!input.isPlaying || dt === 0) return state;
  const { analyser, sampleRate } = input;
  const data = analysisBytes(analyser, analyser.frequencyBinCount);
  analyser.getByteFrequencyData(data);
  if (state.previous.length !== data.length) { state.previous = new Uint8Array(data.length); state.sampled = false; }
  const edges = [30, 250, 2000, Math.min(16000, sampleRate / 2)];
  for (let band = 0; band < 3; band++) {
    const from = Math.max(1, Math.ceil(edges[band] * analyser.fftSize / sampleRate));
    const to = Math.min(data.length, Math.ceil(edges[band + 1] * analyser.fftSize / sampleRate));
    let power = 0, flux = 0;
    for (let bin = from; bin < to; bin++) {
      const level = data[bin] / 255;
      power += level * level;
      flux += Math.max(0, data[bin] - state.previous[bin]) / 255;
    }
    const count = Math.max(1, to - from), target = Math.sqrt(power / count);
    const rise = state.sampled ? Math.min(1, Math.max(0, flux / count - .008) * 7) : 0;
    state.levels[band] += (target - state.levels[band]) * (1 - Math.exp(-dt * (target > state.levels[band] ? 18 : 5)));
    state.attacks[band] = Math.max(rise, state.attacks[band] * Math.exp(-dt * 12));
  }
  state.previous.set(data); state.sampled = true; state.time = time;
  state.phase += dt * (.12 + Math.max(...state.levels) * .65);
  return state;
}
