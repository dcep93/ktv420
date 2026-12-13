import { color, seed, stemRoles, type ArtFrame } from './artSceneState';
import { musicalPulse } from './musicalMotion';

export function spherePoint(latitude: number, longitude: number) {
  const ring = Math.cos(latitude);
  return { x: ring * Math.sin(longitude), y: Math.sin(latitude), z: ring * Math.cos(longitude) };
}
export function mirrorLight(x: number, y: number, z: number) {
  return 0.09 + 0.91 * Math.max(0, x * -0.46 + y * -0.55 + z * 0.7);
}
export function drawDiscoBall({ c, w, h, state }: ArtFrame) {
  const music = state.music,
    energy = Math.max(...Object.values(music.levels));
  if (energy < 0.001) return;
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
    if (Math.hypot(x - cx, y - cy) < radius * 1.1) continue;
    if (!isVocal) {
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
  const voice = music.levels.vocals;
  if (voice > 0.001) {
    c.globalCompositeOperation = 'source-over';
    const scale = Math.min(h * 0.133, w * 0.105);
    const spacing = (w + scale * 2) / 4;
    for (let i = 0; i < 4; i++) {
      const travel = t * scale * 0.68 + spacing * i;
      const x = (travel % (w + 2 * scale)) - scale;
      c.save();
      c.translate(x, h * 0.926);
      c.scale(scale, scale);
      c.globalAlpha = Math.min(1, Math.sqrt(voice) * 1.4);
      marchingCub(c, (travel / scale) * 7.7, voice);
      c.restore();
    }
  }
}
function marchingCub(c: CanvasRenderingContext2D, phase: number, voice: number) {
  const step = Math.sin(phase),
    rise = Math.cos(phase);
  function oval(x: number, y: number, rx: number, ry: number, tint: string, a = 0) {
    c.fillStyle = tint;
    c.beginPath();
    c.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    c.fill();
  }
  const fur = '#ff87be',
    far = '#c44784',
    cream = '#ffd4d5',
    dark = '#35132b';
  oval(0, 0, 0.32, 0.039, '#130c20');
  c.lineCap = 'round';
  function limbs(side: number) {
    const x = step * side * 0.21,
      lift = Math.max(0, side * rise) * (0.105 + 0.12 * voice);
    const tint = side === 1 ? fur : far;
    c.strokeStyle = tint;
    c.lineWidth = 0.125;
    c.beginPath();
    c.moveTo(-0.02, -0.27);
    c.quadraticCurveTo(x + 0.06, -0.15 - lift, x, -0.066 - lift);
    c.stroke();
    oval(x + 0.042, -0.056 - lift, 0.112, 0.059, tint, -lift);
    c.beginPath();
    c.moveTo(-0.049, -0.5);
    c.lineTo(-x - 0.04, -0.345 - Math.abs(x) * 0.64);
    c.stroke();
  }
  limbs(-1);
  c.translate(0, -0.036 * step * step);
  oval(-0.225, -0.32, 0.071, 0.069, cream);
  oval(0, -0.404, 0.223, 0.265, fur, -0.12);
  oval(0.085, -0.391, 0.128, 0.171, cream);
  oval(-0.124, -0.877, 0.099, 0.102, fur);
  oval(-0.124, -0.877, 0.054, 0.058, far);
  oval(0.19, -0.9, 0.083, 0.086, fur);
  oval(0.042, -0.72, 0.251, 0.213, fur);
  oval(0.232, -0.66, 0.128, 0.085, cream);
  oval(0.323, -0.7, 0.046, 0.036, dark);
  oval(0.15, -0.751, 0.024, 0.032, dark);
  oval(0.069, -0.672, 0.046, 0.023, '#ff5396');
  limbs(1);
}
function sizeOfPool(width: number, bass: number) {
  return width * (0.005 + bass * 0.045);
}
