import { reflectedPosition } from './sceneMotion';
import { color, seed, type ArtFrame } from './artSceneState';
import { musicalHistory, musicalRoles } from './musicalMotion';

// Coprime crossing counts guarantee an occasional exact corner, even when
// playback skips the collision frame. Audio never changes a square's path.
export function inkPosition(time: number, role: number) {
  const period = 41 + role * 6;
  const elapsed = time + period - (8 + 9 * role);
  const age = ((elapsed % period) + period) % period;
  const x = reflectedPosition(elapsed, period / 3, role % 2);
  const y = reflectedPosition(elapsed, period / 4, Math.floor(role / 2));
  return { x, y, age };
}

export function drawInk({ c, w, h, state }: ArtFrame) {
  const music = state.music,
    size = Math.min(w, h);
  c.globalCompositeOperation = 'lighter';
  for (const [role, name] of musicalRoles.entries()) {
    const level = music.levels[name];
    if (level < 0.001) continue;
    const width = size * [0.096, 0.145, 0.117, 0.084][role];
    const { x, y, age } = inkPosition(state.time, role);
    const left = x * (w - width),
      top = y * (h - width);
    for (let i = 24; i > 0; i--) {
      const lag = i * 0.073;
      const past = inkPosition(state.time - lag, role);
      const alpha = musicalHistory(music, name, lag) * (1 - i / 25);
      const inset = (width * i) / 64;
      c.strokeStyle = color(name, alpha * 0.36);
      c.lineWidth = Math.max(1, width * 0.029);
      c.strokeRect(past.x * (w - width) + inset, past.y * (h - width) + inset, width - inset * 2, width - inset * 2);
    }
    const glow = c.createRadialGradient(
      left + width / 2,
      top + width / 2,
      0,
      left + width / 2,
      top + width / 2,
      width * 1.5,
    );
    glow.addColorStop(0, color(name, level * 0.63));
    glow.addColorStop(1, color(name, 0));
    c.fillStyle = glow;
    c.fillRect(left - width, top - width, width * 3, width * 3);
    const glass = c.createLinearGradient(left, top, left + width, top + width);
    glass.addColorStop(0, color(name, level));
    glass.addColorStop(0.52, color(name, level * 0.12));
    glass.addColorStop(1, color(name, level * 0.72));
    c.fillStyle = glass;
    c.fillRect(left, top, width, width);
    c.lineWidth = Math.max(1, width * 0.049);
    c.strokeStyle = color(name, Math.min(1, level * 2));
    c.strokeRect(left, top, width, width);
    if (age >= 2) continue;
    const corner = inkPosition(state.time - age, role);
    c.save();
    c.translate(Math.round(corner.x) * w, Math.round(corner.y) * h);
    c.scale(corner.x > 0.5 ? -1 : 1, corner.y > 0.5 ? -1 : 1);
    const u = age / 2,
      life = (1 - u) ** 2;
    for (let i = 0; i < 80; i++) {
      const angle = (seed(i + 79) * Math.PI) / 2;
      const distance = size * (1 - life) * (0.11 + 0.81 * seed(i + 1));
      const dx = Math.cos(angle) * distance,
        dy = Math.sin(angle) * distance;
      c.fillStyle = color(musicalRoles[i % 4], life * level * 1.7);
      c.fillRect(dx, dy, size * 0.008 * life, size * 0.016 * life);
    }
    c.restore();
  }
}
