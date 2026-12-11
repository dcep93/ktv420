import type { Gta6AudioFrame, Gta6HitHistory } from './gta6Audio';

/** Audio-triggered accents, with a short attack and a smooth tail. */
export function gta6HitPulse(hits: Gta6HitHistory, time: number, decay: number) {
  let pulse = 0;
  for (let i = 0; i < hits.count; i++) {
    const age = Math.max(0, time - hits.times[i]);
    const shape = (1 - Math.exp(-age * 90)) * Math.exp(-age * decay);
    pulse = Math.max(pulse, hits.strengths[i] * shape * 2.2);
  }
  return Math.min(1, pulse);
}

/** White/amber drum hits illuminate fixtures, with a chase into the distance. */
export function gta6FixtureEnergy(audio: Gta6AudioFrame, z: number) {
  let chase = 0;
  for (let i = 0; i < audio.drumHits.count; i++) {
    const age = audio.effectTime - audio.drumHits.times[i];
    const distance = Math.abs(z - (12 + age * 500));
    chase = Math.max(chase, Math.max(0, 1 - distance / 65) * Math.max(0, 1 - age / .65) * audio.drumHits.strengths[i]);
  }
  const pulse = gta6HitPulse(audio.drumHits, audio.effectTime, 9);
  return Math.min(1, audio.levels.drums * .18 + pulse * .85 + chase * .3);
}

/** Bass notes hold a pool of light; their attacks make it breathe distinctly. */
export function gta6BassDrive(audio: Gta6AudioFrame, party: boolean) {
  const pulse = gta6HitPulse(audio.bassHits, audio.effectTime, 5);
  return Math.min(1, audio.levels.bass * (party ? 1.05 : .85) + pulse * (party ? .75 : .45));
}
