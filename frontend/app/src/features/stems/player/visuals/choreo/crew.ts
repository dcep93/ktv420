import type { Cue, Levels } from './score';
import type { Dancer } from './motion';
import { mesh, camera } from './mesh';
import { dress } from './costumes';
import { skins, type SkinId } from './skins';

export function drawCrew(ctx: CanvasRenderingContext2D, cast: Dancer[], cue: Cue, levels: Levels, skin: SkinId, w: number, h: number) {
  const { project, focal } = camera(cue, cast[0].origin, w, h);
  const model = mesh(project, w, h);
  const chosen = skins.find(s => s.id === skin)!;
  ctx.save();
  for (const [i, d] of cast.entries()) {
    const [x, y, z] = project(d.origin);
    if (d.opacity < .01 || z < 1 || x < -470 || x > w + 470) continue;
    const radius = focal / z;
    ctx.globalAlpha = .48 * d.opacity;
    ctx.fillStyle = '#050620';
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 1.05, radius * .17, 0, 0, Math.PI * 2);
    ctx.fill();
    if (i === 0) {
      ctx.globalAlpha = .43 + .52 * levels.drums;
      ctx.lineWidth = 2 + levels.drums * 3;
      ctx.strokeStyle = chosen.colors[2];
      ctx.beginPath();
      ctx.ellipse(x, y, radius * 1.31, radius * .217, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    dress(model, d, skin, levels, i === 0);
  }
  ctx.globalAlpha = 1;
  model.draw(ctx);
  ctx.restore();
}
