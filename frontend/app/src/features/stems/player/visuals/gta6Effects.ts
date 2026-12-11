import type { Gta6AudioFrame } from './gta6Audio';

/** White/amber hits propagate along real overhead fixtures. */
export function gta6FixtureEnergy(audio: Gta6AudioFrame, z: number) {
  let hit = 0;
  for (let i = 0; i < audio.drumHits.count; i++) {
    const age = audio.effectTime - audio.drumHits.times[i];
    const distance = Math.abs(z - (12 + age * 500));
    hit = Math.max(hit, Math.max(0, 1 - distance / 65) * (1 - age / .65) * audio.drumHits.strengths[i]);
  }
  return Math.min(1, audio.levels.drums * .65 + hit);
}

export function createGta6SceneLight() { return { level: 0, lastTime: -1 }; }
export type Gta6SceneLight = ReturnType<typeof createGta6SceneLight>;

/** Nearby fixtures gently illuminate the scene; silence fades and mute clears. */
export function updateGta6SceneLight(state: Gta6SceneLight, audio: Gta6AudioFrame, time: number, playing: boolean, enabled: boolean) {
  const reset = state.lastTime < 0 || time < state.lastTime || time - state.lastTime > .5;
  const dt = reset ? 0 : Math.max(0, Math.min(.1, time - state.lastTime));
  state.lastTime = time;
  const target = (gta6FixtureEnergy(audio, 24) + gta6FixtureEnergy(audio, 60) + gta6FixtureEnergy(audio, 100)) / 3;
  if (!enabled) state.level = 0;
  else if (reset) state.level = target;
  else if (playing) state.level += (target - state.level) * (1 - Math.exp(-dt * (target > state.level ? 14 : 5)));
  return state.level;
}

export function drawGta6SceneLight(c: CanvasRenderingContext2D, w: number, h: number, level: number, party: boolean) {
  if (level <= 0) return;
  c.save();
  // Screen blending lifts existing detail. Even maximum input adds only a
  // restrained warm illumination, with no exposure jumps or geometry changes.
  c.globalCompositeOperation = 'screen';
  c.fillStyle = `rgba(255,226,190,${Math.min(1, level) * (party ? .035 : .025)})`;
  c.fillRect(0, 0, w, h);
  c.restore();
}
