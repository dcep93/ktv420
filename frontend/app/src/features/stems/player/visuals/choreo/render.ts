import { cueAt, type ChoreoScore, type Levels } from './score';
import { lighting, type Articulation } from './motion';
import { lights } from './lights';
import { defaultSkin, type SkinId } from './skins';
import { backdrop } from './stage';
import { createMusicalMotion, musicalPulse, updateMusicalMotion, type MusicalMotion } from '../musicalMotion';
import { stemRole, type StemVoice } from '../stemScene';

const states = new WeakMap<HTMLCanvasElement, { motion: MusicalMotion; enabled: number; floor: Levels }>();

export function resetChoreo(canvas: HTMLCanvasElement) {
  states.delete(canvas);
}

export function drawChoreo(canvas: HTMLCanvasElement, score: ChoreoScore, voices: readonly StemVoice[], time: number, playing: boolean, skin: SkinId = defaultSkin) {
  const enabled = voices.reduce((mask, voice) => mask * 2 + Number(voice.audible), 1);
  let cached = states.get(canvas);
  // Re-sample the stored stereo envelopes on paused mute/unmute as well as on
  // a seek. MusicalMotion otherwise deliberately freezes while paused.
  if (!cached || (!playing && (cached.enabled !== enabled || cached.motion.lastTime !== time))) {
    cached = { motion: createMusicalMotion(), enabled, floor: { vocals: 0, drums: 0, bass: 0, other: 0 } };
    states.set(canvas, cached);
  }
  const state = cached.motion;
  const dt = time - state.lastTime;
  const reset = state.lastTime < 0 || dt < 0 || dt > .5 || cached.enabled !== enabled;
  cached.enabled = enabled;
  updateMusicalMotion(state, voices, time, playing);
  // Floor dimmers follow sustained energy. The roof still gets the raw
  // transients. Reseed on a seek or mute so no old phrase bleeds through.
  for (const key of ['vocals', 'drums', 'bass', 'other'] as const) {
    const delta = state.levels[key] - cached.floor[key];
    cached.floor[key] += delta * (reset ? 1 : 1 - Math.exp(-dt * (delta > 0 ? 5 : 3)));
  }
  // Open the shutter on the attack frame, even when the next animation
  // frame would arrive after the peak of the short percussion envelope.
  const drums = state.gestures.drums;
  const attack = drums.count && drums.lastHit === state.time
    ? drums.strengths[drums.count - 1] : musicalPulse(state, 'drums', 17);
  // Keep the airborne gesture alive through the rests between words.
  // Explicit mute/solo still returns the stage to the instrumental lights.
  const vocalsEnabled = voices.some(v => v.audible && (v.input || stemRole(v.name, v.input) === 'vocals'));
  paintChoreo(canvas, score, time, {
    ...state.levels,
    vocals: state.vocalLight,
  }, skin, { attack, vocalsEnabled, floor: cached.floor });
}

export function paintChoreo(canvas: HTMLCanvasElement, score: ChoreoScore, time: number, input: Levels, skin: SkinId = defaultSkin, live?: Articulation) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.width || !canvas.height) return;
  const cue = cueAt(score, time);
  const h = 1000, w = h * canvas.width / canvas.height;
  const scale = canvas.height / h;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowBlur = 0;
  backdrop(canvas, ctx, w, skin);
  const state = lighting(cue, input, live);
  lights(ctx, w, state, skin);
  ctx.restore();
}
