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
  water.addColorStop(.55, scuba ? '#105677' : '#083053');
  water.addColorStop(1, scuba ? '#073950' : '#020a20');
  c.fillStyle = water;
  c.fillRect(0, 0, w, h);
  glow(c, w * .5 + h * .25, 0, h * .72, '#89f8ff', .08 + m.vocalLight * .5);
  glow(c, w * .28, h * .73, h * .77, '#148eff', m.levels.bass * .55);
  glow(c, w * .75, h * .85, h * .54, '#32edc7', m.levels.other * .29);
  glow(c, w * .29, 0, h * .34, '#cefffd', Math.max(kick, m.levels.drums) * .48);
  tank({ c, w, h, t: state.time, m, kick }, scuba);
}
