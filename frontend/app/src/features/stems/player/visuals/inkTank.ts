import { reflectedPosition } from './sceneMotion';
import { color, seed, type ArtFrame } from './artSceneState';
import { musicalHistory, musicalRoles } from './musicalMotion';

// Coprime crossing counts guarantee an occasional exact corner, even when
// playback skips the collision frame. Audio never changes a square's path.
export function inkPosition(time: number, role: number) {
  // Keep the leisurely crossing speeds, but let the axes drift through
  // near misses. Each square now finds a corner roughly once per 14 minutes.
  const period = 790 + role * 79;
  const elapsed = time + period - (103 + 221 * role);
  const age = ((elapsed % period) + period) % period;
  const x = reflectedPosition((elapsed / period) * 59, 1, role % 2);
  const y = reflectedPosition((elapsed / period) * 79, 1, Math.floor(role / 2));
  return { x, y, age };
}

export function drawInk({ c, w, h, state }: ArtFrame) {
  const music = state.music,
    size = Math.min(w, h);
  c.globalCompositeOperation = 'lighter';
  for (const [role, name] of musicalRoles.entries()) {
    const pigment = (value: number) => Math.pow(value, name === 'bass' ? 0.38 : 0.72);
    const level = pigment(music.levels[name]);
    if (level < 0.001) continue;
    const width = size * [0.096, 0.145, 0.117, 0.084][role];
    const { x, y, age } = inkPosition(state.time, role);
    const left = x * (w - width),
      top = y * (h - width);
    // Curl older pigment away from the path. The age coordinate follows
    // each parcel of ink through a bounce, including around a corner.
    for (let i = 34; i > 0; i--) {
      const u = i / 35,
        lag = u * 2.9;
      const density = pigment(musicalHistory(music, name, lag)) * (1 - u);
      if (density < 0.002) continue;
      const past = inkPosition(state.time - lag, role);
      const spin = 8 * u + role + state.time * 0.73;
      const cx = past.x * (w - width) + width * (0.5 + u * 0.47 * Math.sin(spin));
      const cy = past.y * (h - width) + width * (0.5 + u * 0.65 * Math.cos(1.42 * spin));
      const r = width * (0.16 + 0.4 * density + 0.21 * u);
      c.fillStyle = color(name, density * 0.038);
      c.strokeStyle = color(name, density * 0.17);
      c.lineWidth = width * 0.012;
      c.beginPath();
      for (let j = 0; j < 16; j++) {
        const angle = (j * Math.PI) / 8;
        const length = r * (1 + 0.2 * Math.sin(3 * angle + spin) + 0.1 * Math.cos(5 * angle - spin * 2));
        c.lineTo(cx + length * Math.cos(angle), cy + length * Math.sin(angle));
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(
        cx + r * 1.48 * Math.cos(spin * 2),
        cy + r * 1.48 * Math.sin(spin * 2),
        r * (0.05 + 0.09 * u),
        0,
        Math.PI * 2,
      );
      c.fillStyle = color(name, density * 0.58);
      c.fill();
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
    c.beginPath();
    c.roundRect(left, top, width, width, width * 0.18);
    c.fill();
    c.lineWidth = Math.max(1, width * 0.049);
    c.strokeStyle = color(name, Math.min(1, level * 2));
    c.stroke();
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
