import { clamp, cueAt, type ChoreoScore, type Levels } from './score';
import { ensemble, lead } from './motion';
import { drawCrew } from './crew';
import { defaultSkin, type SkinId } from './skins';
import { atmosphere, stage } from './stage';
import { createMusicalMotion, musicalPulse, updateMusicalMotion, type MusicalMotion } from '../musicalMotion';
import type { StemVoice } from '../stemScene';

const states = new WeakMap<HTMLCanvasElement, { motion: MusicalMotion; enabled: number }>();

export function resetChoreo(canvas: HTMLCanvasElement) {
  states.delete(canvas);
}

export function drawChoreo(canvas: HTMLCanvasElement, score: ChoreoScore, voices: readonly StemVoice[], time: number, playing: boolean, skin: SkinId = defaultSkin) {
  const enabled = voices.reduce((mask, voice) => mask * 2 + Number(voice.audible), 1);
  let cached = states.get(canvas);
  // Re-sample the stored stereo envelopes on paused mute/unmute as well as on
  // a seek. MusicalMotion otherwise deliberately freezes while paused.
  if (!cached || (!playing && cached.enabled !== enabled)) {
    cached = { motion: createMusicalMotion(), enabled };
    states.set(canvas, cached);
  }
  cached.enabled = enabled;
  const state = cached.motion;
  updateMusicalMotion(state, voices, time, playing);
  paintChoreo(canvas, score, time, {
    ...state.levels,
    vocals: state.vocalLight,
    drums: Math.max(state.levels.drums, musicalPulse(state, 'drums')),
  }, skin);
}

export function paintChoreo(canvas: HTMLCanvasElement, score: ChoreoScore, time: number, input: Levels, skin: SkinId = defaultSkin) {
  const ctx = canvas.getContext('2d');
  if (!ctx || !canvas.width || !canvas.height) return;
  const cue = cueAt(score, time);
  const gain = cue.figure.response;
  const levels = {
    vocals: clamp(input.vocals * gain.vocals), drums: clamp(input.drums * gain.drums),
    bass: clamp(input.bass * gain.bass), other: clamp(input.other * gain.other),
  };
  const hero = lead(cue, levels);
  const h = 1000, w = h * canvas.width / canvas.height;
  const scale = canvas.height / h;
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowBlur = 0;
  stage(ctx, w, cue, levels, skin);
  drawCrew(ctx, ensemble(cue, hero, levels), cue, levels, skin, w, h);
  atmosphere(ctx, w, cue, levels, skin);
  ctx.restore();
}
