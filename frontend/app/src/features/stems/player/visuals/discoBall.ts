import { color, seed, stemRoles, type ArtFrame } from './artSceneState';
import { musicalHistory, musicalPulse, type MusicalMotion } from './musicalMotion';

export function spherePoint(latitude: number, longitude: number) {
  const ring = Math.cos(latitude);
  return { x: ring * Math.sin(longitude), y: Math.sin(latitude), z: ring * Math.cos(longitude) };
}
export function mirrorLight(x: number, y: number, z: number) {
  return 0.09 + 0.91 * Math.max(0, x * -0.46 + y * -0.55 + z * 0.7);
}
export function drawDiscoBall({ c, w, h, state }: ArtFrame) {
  const music = state.music;
  const hit = musicalPulse(music, 'drums', 15),
    bass = Math.min(1, music.levels.bass + musicalPulse(music, 'bass', 5) * 0.3);
  const t = state.time,
    radius = Math.min(w * 0.28, h * 0.35),
    cx = w * 0.5,
    cy = h * 0.43;
  const halo = c.createRadialGradient(cx, cy, radius * 0.3, cx, cy, radius * 1.8);
  halo.addColorStop(0, 'rgba(113,83,128,.2)');
  halo.addColorStop(1, 'rgba(113,83,128,0)');
  c.fillStyle = halo;
  c.fillRect(cx - radius * 1.8, cy - radius * 1.8, radius * 3.6, radius * 3.6);
  // A floor plane and off-center soft shadow give the ball weight and height.
  const floor = c.createLinearGradient(0, h * 0.7, 0, h);
  floor.addColorStop(0, '#100d17');
  floor.addColorStop(1, '#26202e');
  c.fillStyle = floor;
  c.fillRect(0, h * 0.78, w, h * 0.22);
  c.save();
  c.translate(cx + radius * 0.2, h * 0.87);
  c.scale(1, 0.2);
  const shadow = c.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius * 1.1);
  shadow.addColorStop(0, 'rgba(0,0,0,.8)');
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = shadow;
  c.fillRect(-radius * 1.1, -radius * 1.1, radius * 2.2, radius * 2.2);
  c.restore();
  c.strokeStyle = '#665869';
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(cx, 0);
  c.lineTo(cx, cy - radius);
  c.stroke();
  c.fillStyle = '#0a0910';
  c.beginPath();
  c.arc(cx, cy, radius, 0, Math.PI * 2);
  c.fill();
  // A hanging mirror ball turns leisurely: one revolution per four song minutes.
  const rotation = (t * Math.PI * 2) / 240,
    rows = 18,
    cols = 36;
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const lat = -Math.PI / 2 + ((row + 0.5) / rows) * Math.PI;
      const lon = (col / cols) * Math.PI * 2 + rotation;
      const center = spherePoint(lat, lon);
      if (center.z <= 0.015) continue;
      const role = stemRoles[Math.floor(seed(row * cols + col + 73) * 4)],
        raw = music.levels[role as keyof typeof music.levels];
      const level = role === 'drums' ? Math.min(1, raw * 0.12 + hit) : raw;
      if (level < 0.001) continue;
      const light = mirrorLight(center.x, center.y, center.z);
      c.beginPath();
      for (let corner = 0; corner < 4; corner++) {
        const latitude = lat + ((corner < 2 ? -0.46 : 0.46) * Math.PI) / rows;
        const longitude = lon + ((corner === 0 || corner === 3 ? -0.46 : 0.46) * Math.PI * 2) / cols;
        const point = spherePoint(latitude, longitude);
        const x = cx + point.x * radius,
          y = cy + point.y * radius;
        if (!corner) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
      c.fillStyle = color(role, level * light * 1.4 * (0.68 + seed(row * cols + col) * 0.3));
      c.fill();
      // Tight specular lobe moves across individual facets as the sphere turns.
      const highlight = Math.max(0, center.x * -0.24 + center.y * -0.35 + center.z * 0.905);
      const glint = Math.pow(highlight, 32) * level;
      if (glint > 0.03) {
        c.fillStyle = `rgba(255,242,220,${Math.min(0.85, glint)})`;
        c.fill();
      }
    }
  // Broad shade is independent of the random tile colors: a sphere, never a disc.
  const shade = c.createRadialGradient(
    cx - radius * 0.4,
    cy - radius * 0.45,
    radius * 0.1,
    cx - radius * 0.2,
    cy - radius * 0.25,
    radius * 1.3,
  );
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(0.5, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,.75)');
  c.fillStyle = shade;
  c.beginPath();
  c.arc(cx, cy, radius, 0, Math.PI * 2);
  c.fill();
  c.globalCompositeOperation = 'lighter';
  // Bass changes the footprint of reflected pools; the ball itself stays steady.
  for (let i = 0; i < 7 && bass > 0.001; i++) {
    const x = w * (0.12 + i * 0.125),
      y = h * (0.86 + (i % 2) * 0.06);
    c.fillStyle = `rgba(101,194,217,${bass * 0.35})`;
    c.beginPath();
    c.ellipse(x, y, sizeOfPool(w, bass), h * (0.003 + bass * 0.012), -0.15, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < 48; i++) {
    const isVocal = i % 3 === 0,
      isDrum = i % 3 === 1;
    const role = isVocal ? 'vocals' : isDrum ? 'drums' : 'other';
    const level = isDrum ? hit : music.levels[role];
    if (level < 0.001) continue;
    const a = seed(i + 771) * Math.PI * 2 + rotation * 0.75;
    const x = cx + Math.sin(a) * w * (0.2 + seed(i + 13) * 0.35),
      y = h * (0.13 + seed(i + 45) * 0.62);
    const gap = Math.hypot(x - cx, y - cy) - radius;
    if (isVocal) {
      vocalReflection(c, music, i, x, y, radius, gap);
      continue;
    }
    if (gap < radius * 0.1) continue;
    const r = isDrum ? 1 + hit * 4 : 1 + music.texture[i % 3] * 5;
    c.fillStyle = color(role, level * 0.7);
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    if (isDrum) {
      c.strokeStyle = `rgba(255,237,206,${hit * 0.7})`;
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(x - r * 2, y);
      c.lineTo(x + r * 2, y);
      c.moveTo(x, y - r * 2);
      c.lineTo(x, y + r * 2);
      c.stroke();
    }
  }
}

// These small reflections trace the last two thirds of a second of singing.
// Leave an unlit gap around the mirror, fading the whole stroke as it approaches.
function vocalReflection(
  c: CanvasRenderingContext2D,
  music: MusicalMotion,
  i: number,
  x: number,
  y: number,
  radius: number,
  gap: number,
) {
  const length = radius * (0.16 + 0.1 * seed(i + 487));
  const fade = Math.min(1, (gap - 0.68 * length) / (0.44 * radius));
  if (fade <= 0) return;
  const level = 0.58 * music.levels.vocals + 0.42 * music.vocalLight;
  const strength = fade * Math.pow(level, 0.78) * (0.75 + 0.25 * seed(i + 734));
  if (strength < 0.002) return;
  const phase = i * 2.41 + music.time * 2.1;
  const fraction = music.time - music.tick / 30;
  const pen = Math.max(1.1, radius * 0.0072);
  c.save();
  c.translate(x, y);
  c.rotate(0.33 * Math.sin(i + music.time * 0.16));
  c.lineCap = 'round';
  const pink = c.createLinearGradient(-length / 2, 0, length / 2, 0);
  pink.addColorStop(0, '#fe399800');
  pink.addColorStop(0.45, '#ff478f');
  pink.addColorStop(1, '#ffacd6');
  c.strokeStyle = pink;
  c.beginPath();
  const head = length * (0.1 - 0.25 * level + 0.21 * level * Math.sin(phase));
  let lastX = length / 2,
    lastY = head;
  c.moveTo(lastX, lastY);
  for (let j = 1; j <= 16; j++) {
    const u = j / 16;
    const voice = musicalHistory(music, 'vocals', u * 0.64 - fraction);
    const px = length * (0.5 - u);
    const py = length * (0.1 - 0.25 * voice + 0.21 * voice * Math.sin(phase - u * 10));
    c.quadraticCurveTo(lastX, lastY, (lastX + px) / 2, (lastY + py) / 2);
    lastX = px;
    lastY = py;
  }
  c.lineTo(lastX, lastY);
  c.globalAlpha = strength * 0.05;
  c.lineWidth = pen * 6;
  c.stroke();
  c.globalAlpha = strength * 0.14;
  c.lineWidth = pen * 2.7;
  c.stroke();
  c.globalAlpha = strength;
  c.lineWidth = pen;
  c.stroke();
  c.fillStyle = '#ff97c7';
  c.beginPath();
  c.arc(length / 2, head, pen * (0.48 + 0.74 * music.vocalLight), 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function sizeOfPool(width: number, bass: number) {
  return width * (0.005 + bass * 0.045);
}
