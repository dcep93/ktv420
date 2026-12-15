import { visualRms, waveform } from './analysis';

// Follow individual syllables before the slower scene-wide smoothing.
// A short release bridges waveform ripples but leaves space between words.
export function vocalLight(previous: number, vocals: number, dt: number) {
  const target = Number.isFinite(vocals) ? Math.min(1, Math.max(0, vocals * 1.3)) : 0;
  // A newly audible stem can arrive at the same timestamp as the last frame.
  if (dt < 0 || dt > .5 || (dt === 0 && previous === 0)) return target;
  const rate = target > previous ? 48 : 22;
  return previous + (target - previous) * (1 - Math.exp(-rate * dt));
}

export const stemRoles = ['drums', 'bass', 'vocals', 'other', 'original'] as const;
export type StemRole = typeof stemRoles[number];
export type StemVoice = { name: string; input: boolean; analyser: AnalyserNode; audible: boolean; stereoRms?: number };
export type StemResponse = { attack: number; release: number; gapRelease: number };
// Rates per second. Smooth small variations within notes, then shorten the tail
// as the calibrated signal approaches silence. Quiet notes keep their level.
export const lampResponse = { attack: 26, release: 10, gapRelease: 23 };
export function lightRate(response: StemResponse, previous: number, target: number) {
  if (target > previous) return response.attack;
  const quiet = Math.max(0, 1 - target / .12);
  return response.release + (response.gapRelease - response.release) * quiet;
}

export function stemRole(name: string, input: boolean): StemRole {
  if (input) return 'original';
  const stem = name.replace(/\.(mp3|wav)$/i, '').toLowerCase();
  return stem === 'drums' || stem === 'bass' || stem === 'vocals' ? stem : 'other';
}

const emptyLevels = (): Record<StemRole, number> => ({ drums: 0, bass: 0, vocals: 0, other: 0, original: 0 });
export function createStemSceneState() {
  return { vocalLight: 0, levels: emptyLevels(), targets: emptyLevels(), lastTime: -1, pulse: 0,
    strikeTime: -Infinity, vocalWave: undefined as Float32Array | undefined };
}
export type StemSceneState = ReturnType<typeof createStemSceneState>;

// Fixed scaling preserves fader changes. No per-frame buffers or extra audio nodes.
export function updateStemScene(state: StemSceneState, voices: readonly StemVoice[], time: number, playing: boolean, response?: StemResponse) {
  const reset = state.lastTime < 0 || time < state.lastTime || time - state.lastTime > .5;
  const dt = reset ? 0 : Math.max(0, Math.min(.1, time - state.lastTime));
  if (reset) { for (const role of stemRoles) state.levels[role] = 0; state.pulse = 0; state.strikeTime = -Infinity; }
  state.lastTime = time;
  state.vocalWave = undefined;
  for (const role of stemRoles) state.targets[role] = 0;
  for (const voice of voices) {
    if (!voice.audible) continue;
    const role = stemRole(voice.name, voice.input), samples = waveform(voice.analyser);
    const energy = visualRms(voice.analyser, samples, voice.stereoRms) * 3.5;
    state.targets[role] = Math.min(1, state.targets[role] + energy);
    if (role === 'vocals') state.vocalWave = samples;
  }
  const onset = Math.max(0, state.targets.drums - state.levels.drums);
  if (playing && onset > .06 && time - state.strikeTime > .12) state.strikeTime = time;
  state.pulse = playing && state.targets.drums > .001 ? Math.max(onset * 2, state.pulse * Math.exp(-dt * 12)) : 0;
  for (const role of stemRoles) {
    // Explicit mute/solo clears the layer immediately, not just its new emissions.
    const enabled = voices.some(voice => voice.audible && stemRole(voice.name, voice.input) === role);
    const rate = response ? lightRate(response, state.levels[role], state.targets[role]) : 9;
    const elapsed = response ? dt : Math.max(.016, dt);
    state.levels[role] = enabled ? state.levels[role] + (state.targets[role] - state.levels[role]) *
      (reset ? 1 : playing ? 1 - Math.exp(-elapsed * rate) : .25) : 0;
  }
  if (!state.levels.vocals && !state.levels.original) state.vocalLight = 0;
  else if (reset || playing) {
    state.vocalLight = vocalLight(state.vocalLight, state.targets.vocals + .5 * state.targets.original, reset ? -1 : dt);
  }
  if (!voices.some(voice => voice.audible && stemRole(voice.name, voice.input) === 'drums')) state.strikeTime = -Infinity;
  return state;
}

export const sceneColors = { drums: '255,193,112', bass: '120,227,234', vocals: '255,143,194', other: '185,154,255', original: '226,190,141' };
// A gentle opacity curve keeps quiet detail readable on the dark canvas while
// preserving zero for silence and visibly following the fader.
export const color = (role: StemRole, alpha: number) => `rgba(${sceneColors[role]},${Math.pow(Math.max(0, Math.min(1, alpha)), .65)})`;
export const seed = (index: number) => { const value = Math.sin(index * 127.1 + 91.7) * 43758.5453; return value - Math.floor(value); };
