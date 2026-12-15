import { updateMusicalMotion } from './musicalMotion';
import { drawBeach } from './beach';
import { drawAquarium } from './aquarium';
import { drawRockShow } from './rockShow';
import { drawDiscoBall } from './discoBall';
import { beginVisualizer } from './canvas';
import { lampResponse, type StemVoice } from './stemScene';
import { createArtState, updateArtState, type ArtState } from './artSceneState';
import { drawLoom } from './signalLoom';
import { drawInk } from './inkTank';
import type { PlateArtwork } from './plateArtwork';
import { drawPlate } from './resonancePlate';
import { drawMirage } from './hippieMirage';
import { drawGlass } from './glassworks';

export type ArtScene = 'hippie-mirage' | 'signal-loom' | 'ink-tank' | 'resonance-plate' | 'glassworks' | 'beach' | 'aquarium' | 'scuba' | 'rock-show' | 'disco-ball';
const states = new WeakMap<HTMLCanvasElement, { mode: ArtScene; state: ArtState }>();
// The plate's energy weighting already exaggerates dips within a mix.
const plateResponse = { attack: 24, release: 3, gapRelease: 8.5 };
export function resetArtScene(canvas: HTMLCanvasElement) { states.delete(canvas); }
export function drawArtScene(mode: ArtScene, canvas: HTMLCanvasElement, voices: StemVoice[], time: number, playing: boolean, artwork?: PlateArtwork) {
  const surface = beginVisualizer(canvas); if (!surface) return;
  let entry = states.get(canvas);
  if (!entry || entry.mode !== mode) { entry = { mode, state: createArtState() }; states.set(canvas, entry); }
  const { state } = entry;
  const response = mode === 'resonance-plate' ? plateResponse : mode === 'glassworks' ? lampResponse : undefined;
  updateArtState(state, voices, time, playing, response);
  const underwater = mode === 'aquarium' || mode === 'scuba';
  const lamps = mode === 'rock-show' || mode === 'disco-ball';
  if (lamps || underwater || mode === 'hippie-mirage' || mode === 'ink-tank') {
    updateMusicalMotion(state.music, voices, time, playing, lamps ? lampResponse : undefined);
  }
  const { context: c, width: w, height: h } = surface;
  try {
    c.fillStyle = surface.background; c.fillRect(0, 0, w, h);
    const frame = { c, w, h, state };
    if (mode === 'signal-loom') drawLoom(frame);
    else if (mode === 'ink-tank') drawInk(frame);
    else if (mode === 'resonance-plate') drawPlate(frame, artwork);
    else if (mode === 'beach') drawBeach(frame);
    else if (underwater) drawAquarium(frame, mode === 'scuba');
    else if (mode === 'rock-show') drawRockShow(frame);
    else if (mode === 'disco-ball') drawDiscoBall(frame);
    else if (mode === 'hippie-mirage') drawMirage(frame);
    else drawGlass(frame);
  } finally { c.restore(); }
}
