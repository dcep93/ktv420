import { antillaImage } from './sceneImage';
import { wreckSize } from './cinema/water';
import type { ArtFrame } from './artSceneState';
import { glow } from './cinema/foreground';
import { tank, waterLight } from './cinema/ocean';
import { musicalPulse } from './musicalMotion';

// Canvas fallback keeps the same swimmers and timing with cheaper water lighting.
export function drawAquarium({ c, w, h, state }: ArtFrame, scuba = false) {
  const m = { ...state.music, levels: waterLight(state.music) };
  const kick = musicalPulse(m, 'drums', 8);
  const water = c.createLinearGradient(0, 0, 0, h);
  water.addColorStop(0, scuba ? '#0cb4c0' : '#05649f');
  water.addColorStop(0.55, scuba ? '#105677' : '#083053');
  water.addColorStop(1, scuba ? '#073950' : '#020a20');
  c.fillStyle = water;
  c.fillRect(0, 0, w, h);
  const wreck = scuba && antillaImage.read();
  if (wreck) {
    const { width, height } = wreckSize(w, h);
    c.save();
    c.globalAlpha = 0.79 + 0.19 * m.levels.other;
    if (width < w) {
      // Continue the sand below the open water in panoramic layouts.
      const sand = c.createLinearGradient(0, h * 0.71, 0, h);
      sand.addColorStop(0, '#30d7d700');
      sand.addColorStop(0.3, '#64caca');
      sand.addColorStop(1, '#d4d3b9');
      c.fillStyle = sand;
      c.fillRect(0, h * 0.71, w, h * 0.29);
    }
    c.drawImage(wreck, 0, h - height, width, height);
    if (width < w || height < h) {
      const edge =
        width < w
          ? c.createLinearGradient(width * 0.79, 0, width * 1.21, 0)
          : c.createLinearGradient(0, h - height * 1.26, 0, h - height * 0.74);
      edge.addColorStop(0, '#128fa700');
      edge.addColorStop(0.5, '#128fa7');
      edge.addColorStop(1, '#128fa700');
      c.globalAlpha = 1;
      c.fillStyle = edge;
      c.fillRect(0, 0, w, h);
    }
    c.restore();
  }
  glow(c, w * 0.5 + h * 0.25, 0, h * 0.72, '#89f8ff', 0.08 + m.vocalLight * 0.5);
  glow(c, w * 0.28, h * 0.73, h * 0.77, '#148eff', m.levels.bass * 0.55);
  glow(c, w * 0.75, h * 0.85, h * 0.54, '#32edc7', m.levels.other * 0.29);
  glow(c, w * 0.29, 0, h * 0.34, '#cefffd', Math.max(kick, m.levels.drums) * 0.48);
  tank({ c, w, h, t: state.time, m, kick }, scuba);
}
