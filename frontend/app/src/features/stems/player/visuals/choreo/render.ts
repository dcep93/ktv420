import { cueAt, type ChoreoScore, type Levels } from './score';
import { lighting, type Articulation } from './motion';
import { lights } from './lights';
import { defaultSkin, type SkinId } from './skins';
import { backdrop } from './stage';
import { createMusicalMotion, musicalPulse, updateMusicalMotion, type MusicalMotion } from '../musicalMotion';
import { stemRole, type StemVoice } from '../stemScene';

const states = new WeakMap<HTMLCanvasElement, { motion: MusicalMotion; enabled: number }>();

export function resetChoreo(canvas: HTMLCanvasElement) {
  states.delete(canvas);
}

export function drawChoreo(canvas: HTMLCanvasElement, score: ChoreoScore, voices: readonly StemVoice[], time: number, playing: boolean, skin: SkinId = defaultSkin) {
  const enabled = voices.reduce((mask, voice) => mask * 2 + Number(voice.audible), 1);
  let cached = states.get(canvas);
  // Re-sample the stored stereo envelopes on paused mute/unmute as well as on
  // a seek. MusicalMotion otherwise deliberately freezes while paused.
  if (!cached || (!playing && (cached.enabled !== enabled || cached.motion.lastTime !== time))) {
    cached = { motion: createMusicalMotion(), enabled };
    states.set(canvas, cached);
  }
  cached.enabled = enabled;
  const state = cached.motion;
  updateMusicalMotion(state, voices, time, playing);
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
  }, skin, { attack, phrase: state.levels.vocals, vocalsEnabled });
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
