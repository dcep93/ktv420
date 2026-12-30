import { drawKaleidoscope, resetKaleidoscope } from './kaleidoscope';
import { drawCinema, isCinema, resetCinema } from './cinema/render';
import { drawChoreo, resetChoreo } from './choreo/render';
import type { SkinId } from './choreo/skins';
import type { ChoreoScore } from './choreo/score';
import type { PlateArtwork } from './plateArtwork';
import { drawArtScene, resetArtScene } from './artScenes';
import { drawHighway, resetHighway } from './highway';
import { drawGta6, resetGta6 } from './gta6';
import type { VisualizerType } from '../types';
import { drawStemWeather, resetWeather } from './stemWeather';
import { drawStemScene, resetStemScene } from './stemScenes';
import type { StemVoice } from './stemScene';

export const combinedVisualizers = {
  beach: { label: 'Beach' },
  aquarium: { label: 'Aquarium' },
  scuba: { label: 'Scuba' },
  'rock-show': { label: 'Rock Show' },
  'disco-ball': { label: 'Disco Ball' },
  'signal-loom': { label: 'Signal Loom' },
  karaoke: { label: 'Karaoke' },
  choreo: { label: 'Choreo' },
  'ink-tank': { label: 'Ink Tank' },
  'resonance-plate': { label: 'Resonance Plate' },
  kaleidoscope: { label: 'Kaleidoscope' },
  glassworks: { label: 'Glassworks' },
  highway: { label: 'Highway' },
  'gta-6': { label: 'GTA 6' },
  'gta-party': { label: 'GTA 6 Zoom' },
  'stem-weather': { label: 'Stem Weather' },
  'night-city': { label: 'Night City' },
  'stem-garden': { label: 'Stem Garden' },
  'hippie-mirage': { label: 'Hippie Mirage' },
  'stem-orbit': { label: 'Orbit' },
} as const;
export type CombinedVisualizerType = keyof typeof combinedVisualizers;
export function isCombinedVisualizer(type: VisualizerType): type is CombinedVisualizerType {
  return Object.hasOwn(combinedVisualizers, type);
}
export function drawCombinedVisualizer(type: CombinedVisualizerType, canvas: HTMLCanvasElement, voices: StemVoice[], time: number, playing: boolean, artwork?: PlateArtwork, score?: ChoreoScore, skin?: SkinId) {
  if (type === 'karaoke') return; // Lyrics and the two vocal canvases are rendered by the player.
  if (type === 'choreo') {
    if (score) drawChoreo(canvas, score, voices, time, playing, skin);
    return;
  }
  if (isCinema(type) && drawCinema(type, canvas, voices, time, playing)) return;
  if (type === 'kaleidoscope') drawKaleidoscope(canvas,voices,time,playing);
  else if (type === 'stem-weather') drawStemWeather(canvas, voices, time, playing);
  else if (type === 'highway') drawHighway(canvas, voices, time, playing);
  else if (type === 'gta-6' || type === 'gta-party') drawGta6(canvas, voices, time, playing, type === 'gta-party');
  else if (type === 'hippie-mirage' || type === 'signal-loom' || type === 'ink-tank' || type === 'resonance-plate' || type === 'glassworks' || type === 'beach' || type === 'aquarium' || type === 'scuba' || type === 'rock-show' || type === 'disco-ball') drawArtScene(type, canvas, voices, time, playing, artwork);
  else drawStemScene(type, canvas, voices, time, playing);
}
export function resetCombinedVisualizer(canvas: HTMLCanvasElement) { resetKaleidoscope(canvas); resetCinema(canvas); resetChoreo(canvas); resetArtScene(canvas); resetWeather(canvas); resetStemScene(canvas); resetHighway(canvas); resetGta6(canvas); }
