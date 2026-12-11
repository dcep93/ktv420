import { reflectedPosition } from './sceneMotion';
import { color, seed, type ArtFrame } from './artSceneState';
import { musicalHistory, musicalPulse, musicalRoles } from './musicalMotion';

/** Bounded curls carry recent phrases; only audio advances their internal flow. */
export function drawInk({ c, w, h, state }: ArtFrame) {
  const music = state.music, size = Math.min(w, h);
  c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  for (const [role, name] of musicalRoles.entries()) {
    const level = music.levels[name]; if (level < .001) continue;
    const g = music.gestures[name], phase = g.phase, radiusScale = size * .53;
    const cx = radiusScale * .8 + (w - radiusScale * 1.6) * reflectedPosition(phase, 18 + role * 3, seed(role + 811) * 2);
    const cy = radiusScale * .43 + (h - radiusScale * .86) * reflectedPosition(phase, 16 + role * 4, seed(role + 931) * 2);
    if (name === 'drums') {
      for (let i = 0; i < g.count; i++) {
        const age = music.time - g.times[i]; if (age > .8) continue;
        const radius = size * (.015 + age * .16), strength = g.strengths[i] * (1 - age / .8);
        c.strokeStyle = color(name, strength * .6); c.lineWidth = 1 + strength * 2;
        c.beginPath(); c.ellipse(cx, cy, radius * 1.3, radius * .75, -.2, 0, Math.PI * 2); c.stroke();
      }
      // Sustained noisy percussion has texture too, without invented impacts.
      c.fillStyle = color(name, level * .4); c.beginPath(); c.arc(cx, cy, 1 + level * 4, 0, Math.PI * 2); c.fill();
      continue;
    }
    const swell = name === 'bass' ? level + musicalPulse(music, 'bass', 4) * .3 : level * .3;
    const haze = c.createRadialGradient(cx, cy, 0, cx, cy, size * (.2 + swell * .2));
    haze.addColorStop(0, color(name, level * .075)); haze.addColorStop(1, color(name, 0));
    c.fillStyle = haze; c.fillRect(cx - size * .5, cy - size * .5, size, size);
    for (let thread = 0; thread < 14; thread++) {
      const offset = seed(thread + role * 101) * Math.PI * 2;
      c.beginPath(); let previousX = 0, previousY = 0;
      for (let p = 0; p <= 40; p++) {
        const u = p / 40, phrase = musicalHistory(music, name, u * 2.4);
        const twist = name === 'vocals' ? phrase * 2.8 : name === 'other' ? music.texture[thread % 3] * 2 : swell * .5;
        const a = offset + u * (3.8 + twist) + phase * (name === 'bass' ? -.3 : .5);
        const radius = radiusScale * (.04 + u * .36) * (.5 + swell * .65 + (name === 'vocals' ? phrase * .6 : 0));
        const fold = Math.sin(u * 9 + offset + phase) * radiusScale * (.025 + (name === 'other' ? music.texture[thread % 3] * .08 : .015));
        const x = cx + Math.cos(a) * radius * 1.25 + Math.sin(a * 2 + phase) * fold;
        const y = cy + Math.sin(a) * radius * .72 + Math.cos(a * 3 - phase) * fold;
        if (!p) c.moveTo(x, y); else c.quadraticCurveTo(previousX, previousY, (previousX + x) / 2, (previousY + y) / 2);
        previousX = x; previousY = y;
      }
      c.strokeStyle = color(name, level * (thread % 4 === 0 ? .5 : .075));
      c.lineWidth = thread % 4 === 0 ? 1 : size * (name === 'bass' ? .025 : .014); c.stroke();
    }
  }
}
