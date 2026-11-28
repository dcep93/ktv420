import type { Gta6AudioFrame } from './gta6Audio';

/** White/amber hits propagate along real overhead fixtures, never a screen flash. */
export function gta6FixtureEnergy(audio: Gta6AudioFrame, z: number) {
  let hit = 0;
  for (let i = 0; i < audio.drumHits.count; i++) {
    const age = audio.effectTime - audio.drumHits.times[i];
    const distance = Math.abs(z - (12 + age * 500));
    hit = Math.max(hit, Math.max(0, 1 - distance / 65) * (1 - age / .65) * audio.drumHits.strengths[i]);
  }
  return Math.min(1, audio.levels.drums * .65 + hit);
}
