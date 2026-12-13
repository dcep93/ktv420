import { glow } from './cinema/foreground';
import { tank } from './cinema/ocean';
import { updateMusicalMotion } from './musicalMotion';
import { drawBeach } from './beach';
import { drawAquarium } from './aquarium';
import { drawRockShow } from './rockShow';
import { drawDiscoBall } from './discoBall';
import { beginVisualizer } from './canvas';
import type { StemVoice } from './stemScene';
import { createArtState, updateArtState, type ArtState } from './artSceneState';
import { drawLoom } from './signalLoom';
import { drawInk } from './inkTank';
import type { PlateArtwork } from './plateArtwork';
import { drawPlate } from './resonancePlate';
import { drawGlass } from './glassworks';

export type ArtScene = 'signal-loom' | 'ink-tank' | 'resonance-plate' | 'glassworks' | 'beach' | 'aquarium' | 'scuba' | 'rock-show' | 'disco-ball';
const states = new WeakMap<HTMLCanvasElement, { mode: ArtScene; state: ArtState }>();
// A gentle rise and lingering release keep the artwork stable between hits.
// Rates are per second, before the plate's mix-aware brightness curve.
const plateResponse = { attack: 24, release: 3 };
export function resetArtScene(canvas: HTMLCanvasElement) { states.delete(canvas); }
export function drawArtScene(mode: ArtScene, canvas: HTMLCanvasElement, voices: StemVoice[], time: number, playing: boolean, artwork?: PlateArtwork) {
  const surface = beginVisualizer(canvas); if (!surface) return;
  let entry = states.get(canvas);
  if (!entry || entry.mode !== mode) { entry = { mode, state: createArtState() }; states.set(canvas, entry); }
  const { state } = entry;
  updateArtState(state, voices, time, playing, mode === 'resonance-plate' ? plateResponse : undefined);
  if (mode === 'scuba' || mode === 'rock-show' || mode === 'disco-ball' || mode === 'ink-tank') updateMusicalMotion(state.music, voices, time, playing);
  const { context: c, width: w, height: h } = surface;
  try {
    c.fillStyle = surface.background; c.fillRect(0, 0, w, h);
    const frame = { c, w, h, state };
    if (mode === 'signal-loom') drawLoom(frame);
    else if (mode === 'ink-tank') drawInk(frame);
    else if (mode === 'resonance-plate') drawPlate(frame, artwork);
    else if (mode === 'beach') drawBeach(frame);
    else if (mode === 'scuba') {
      c.fillStyle = '#105677'; c.fillRect(0, 0, w, h);
      glow(c, w * .5 + h * .25, 0, h * .4, '#89f8ff', state.music.vocalLight * .2);
      tank({ c, w, h, t: time, m: state.music, kick: 0 }, true);
    }
    else if (mode === 'aquarium') drawAquarium(frame);
    else if (mode === 'rock-show') drawRockShow(frame);
    else if (mode === 'disco-ball') drawDiscoBall(frame);
    else drawGlass(frame);
  } finally { c.restore(); }
}
