import { musicalPulse, type MusicalMotion } from '../musicalMotion';
import { seed } from '../artSceneState';
export type Frame = { c: CanvasRenderingContext2D; w: number; h: number; t: number; m: MusicalMotion; kick: number };
const tau = Math.PI * 2;
export function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  if (alpha < 0.002 || r <= 0) return;
  const fill = c.createRadialGradient(x, y, 0, x, y, r);
  fill.addColorStop(0, color);
  fill.addColorStop(1, color + '00');
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = Math.min(1, alpha);
  c.fillStyle = fill;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}
export function shore({ c, w, h, t, m }: Frame) {
  const beat = musicalPulse(m, 'drums', 6);
  c.save();
  const size = Math.min(w * 0.69, h);
  c.translate(w * 0.59, h * 0.54);
  c.scale(size, size);
  const pier = '#1b233b',
    end = (w * 0.42) / size;
  c.strokeStyle = c.fillStyle = pier;
  c.fillRect(0, -0.046, end, 0.016);
  c.lineWidth = 0.006;
  c.beginPath();
  for (let x = 0.006; x < end; x += 0.036) {
    c.moveTo(x, -0.034);
    c.lineTo(x, 0.031 + 0.019 * x);
    c.moveTo(x, 0.016);
    c.lineTo(x + 0.036, -0.033);
    c.moveTo(x, -0.033);
    c.lineTo(x + 0.036, 0.016);
  }
  c.stroke();
  c.lineWidth = 0.003;
  for (let x = 0.018; x < end; x += 0.068) {
    c.fillStyle = pier;
    c.fillRect(x, -0.077, 0.003, 0.035);
    glow(c, x, -0.077, 0.014 + beat * 0.034, '#ff924a', 0.21 + beat);
    c.fillStyle = '#ffdf8a';
    c.fillRect(x - 0.003, -0.081, 0.008, 0.006);
  }
  // Ticket booth, boardwalk and slowly turning wheel with upright gondolas.
  c.fillStyle = pier;
  c.fillRect(0.037, -0.083, 0.08, 0.04);
  c.beginPath();
  c.moveTo(0.023, -0.083);
  c.lineTo(0.077, -0.116);
  c.lineTo(0.13, -0.083);
  c.fill();
  c.fillStyle = '#ffbc75';
  for (let j = 0; j < 5; j++) c.fillRect(0.045 + j * 0.014, -0.076, 0.008, 0.013);
  c.translate(0.246, -0.174);
  for (const side of [-1, 1]) {
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(side * 0.06, 0.134);
    c.lineWidth = 0.009;
    c.stroke();
  }
  for (const radius of [0.101, 0.091, 0.034]) {
    c.beginPath();
    c.arc(0, 0, radius, 0, tau);
    c.lineWidth = 0.004;
    c.stroke();
  }
  for (let i = 0; i < 18; i++) {
    const a = t * 0.156 + (tau * i) / 18,
      x = 0.101 * Math.cos(a),
      y = 0.101 * Math.sin(a);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(x, y);
    c.lineWidth = 0.002;
    c.stroke();
    c.fillStyle = pier;
    c.fillRect(x - 0.009, y, 0.018, 0.013);
    c.fillStyle = i % 2 ? '#ff9767' : '#ffe8ae';
    c.fillRect(x - 0.006, y + 0.002, 0.012, 0.006);
    glow(c, x, y, 0.029, '#ffc78e', m.levels.other * (0.68 + 0.32 * Math.sin(i - t * 2)));
  }
  c.restore();
  c.fillStyle = pier;
  for (let i = 0; i < 5; i++) {
    const x = w * (((t * 0.026) % 1.5) - 0.32 + 0.059 * i),
      y = h * (0.16 + 0.024 * Math.abs(i - 2) + 0.023 * Math.sin(0.56 * t + i * 0.3));
    const r = size * (0.015 + seed(i) * 0.012),
      wing = r * (0.29 + 0.2 * Math.cos(3 * t + i));
    c.beginPath();
    c.moveTo(x - r, y - wing);
    c.quadraticCurveTo(x - r * 0.3, y - r * 0.41, x, y);
    c.quadraticCurveTo(x + r * 0.3, y - r * 0.41, x + r, y - wing);
    c.quadraticCurveTo(x + r * 0.26, y - r * 0.11, x, y + r * 0.17);
    c.quadraticCurveTo(x - r * 0.26, y - r * 0.11, x - r, y - wing);
    c.fill();
  }
}
function fish(c: CanvasRenderingContext2D, x: number, y: number, r: number, dx: number, phase: number, v: number) {
  c.save();
  c.translate(x, y);
  c.scale(r * dx, r);
  c.rotate(0.13 * Math.sin(phase * 0.27));
  const tail = 0.35 + 0.23 * Math.sin(phase);
  c.fillStyle = '#fead69';
  c.beginPath();
  c.moveTo(-0.62, 0);
  c.lineTo(-1.37, -tail);
  c.lineTo(-1.22, 0);
  c.lineTo(-1.37, tail);
  c.fill();
  c.beginPath();
  c.moveTo(-0.69, -0.14);
  c.quadraticCurveTo(-0.4, -0.59, 0.24, -0.42);
  c.lineTo(0.42, -0.17);
  c.fill();
  const body = c.createLinearGradient(0, -0.38, 0, 0.4);
  body.addColorStop(0, '#0c3c6b');
  body.addColorStop(0.32, '#39cfe5');
  body.addColorStop(0.54, '#ffdf9f');
  body.addColorStop(0.67, '#f57669');
  body.addColorStop(1, '#4b3c6a');
  c.fillStyle = body;
  c.globalAlpha *= 0.62 + 0.38 * v;
  c.beginPath();
  c.moveTo(-0.89, 0);
  c.bezierCurveTo(-0.22, -0.55, 0.48, -0.57, 0.92, -0.03);
  c.bezierCurveTo(0.5, 0.48, -0.15, 0.45, -0.89, 0);
  c.fill();
  c.strokeStyle = 'rgba(255,245,194,' + v + ')';
  c.lineWidth = 0.055;
  c.beginPath();
  c.moveTo(-0.75, -0.04);
  c.quadraticCurveTo(-0.15, -0.24, 0.39, -0.115);
  c.stroke();
  c.fillStyle = '#031627';
  c.beginPath();
  c.arc(0.55, -0.074, 0.088, 0, tau);
  c.fill();
  c.restore();
}
export function tank({ c, w, h, t, m }: Frame) {
  const { bass, vocals, other, drums } = m.levels,
    size = Math.min(w, h);
  // Delay each stroke across the school. Both ends of the pulse have
  // zero slope so successive attacks never teleport fish or reset a stroke.
  const hits = m.gestures.drums;
  const stroke = (delay: number) => {
    let height = 0;
    for (let i = 0; i < hits.count; i++) {
      const u = (m.time - hits.times[i] - delay) / 0.49;
      if (u > 0 && u < 1) height += hits.strengths[i] * Math.sin(Math.PI * u) ** 2;
    }
    return Math.tanh(height * 2.6);
  };
  for (let i = 0; i < 5; i++) {
    const push = stroke(i * 0.048);
    const x = w * (0.11 + 0.19 * i + 0.068 * Math.sin(0.22 * t + i)),
      y = h * (0.35 - push * 0.047 + 0.19 * Math.sin(0.25 * t + i * 14) - 0.016 * Math.sin(0.95 * t + i));
    const r = size * (0.05 + seed(i + 8) * 0.055) * (1 + bass * 0.32 - push * 0.14 + 0.074 * Math.cos(t * 1.6 + i));
    glow(c, x, y, r * 2.2, '#d653ff', 0.015 + bass * 0.21);
    for (let k = 0; k < 14; k++) {
      c.strokeStyle = 'rgba(230,149,255,' + (0.16 + 0.45 * bass) + ')';
      c.lineWidth = Math.max(0.65, r * 0.018);
      c.beginPath();
      for (let j = 0; j <= 18; j++) {
        const a = j / 18;
        c.lineTo(
          x + ((k - 6.5) * 0.12 + Math.sin(t * 1.53 - 9 * a + k * 0.44) * 0.33 * a) * r,
          y + r * a * (1.42 + seed(k + 6) * 1.44),
        );
      }
      c.stroke();
    }
    const bell = c.createRadialGradient(x, y, 0, x, y, r);
    bell.addColorStop(0, '#d483e839');
    bell.addColorStop(0.73, '#9045af15');
    bell.addColorStop(1, '#d486fa66');
    c.fillStyle = bell;
    c.beginPath();
    c.ellipse(x, y, r, r * (0.67 + push * 0.35), 0, Math.PI, tau);
    for (let j = 1; j <= 8; j++)
      c.quadraticCurveTo(x + r * (1.125 - j * 0.25), y + r * 0.21, x + r * (1 - j * 0.25), y);
    c.fill();
  }
  // Each attack releases a group of bubbles. Its path is independent of later hits.

  for (let i = 0; i < hits.count; i++) {
    const age = m.time - hits.times[i];
    if (age < 0 || age > 2.6) continue;
    const origin = seed(Math.floor(hits.times[i] * 90));
    for (let b = 0; b < 9; b++) {
      const u = age / 2.6;
      const x = w * origin + h * (0.025 * Math.sin(u * 8 + b) + (seed(b + 64) - 0.5) * u * 0.22);
      const y = h * (0.94 - u * (0.52 + 0.44 * seed(b + 58)));
      const r = size * (0.003 + 0.012 * seed(b + 36)) * (1 + u * 0.5);
      c.strokeStyle = 'rgba(162,251,255,' + hits.strengths[i] * Math.min(1, age * 8) * (1 - u) + ')';
      c.lineWidth = Math.max(0.8, r * 0.13);
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      c.moveTo(x - r * 0.7, y);
      c.arc(x, y, r * 0.7, Math.PI, Math.PI * 1.4);
      c.stroke();
    }
  }
  for (let i = 0; i < 66; i++) {
    const group = i % 4,
      dir = group % 2 ? -1 : 1;
    const phase = i * 8.62 + t * (2.5 + seed(i) * 1.4);
    const swim = t * (0.018 + group * 0.004) + 0.012 * Math.sin(0.33 * t + group);
    const x = ((swim + group * 0.37 + seed(i + 534) * 0.46) % 1.5) - 0.25;
    const hop = stroke(0.08 * group + 0.16 * x);
    const y =
      0.24 -
      hop * 0.072 -
      vocals * 0.05 +
      0.15 * group +
      0.079 * Math.sin(x * 5 + t * 0.28 + group) +
      0.013 * Math.sin(phase * 0.43) +
      (seed(i + 80) - 0.5) * 0.16;
    const px = (dir === 1 ? x : 1 - x) * w;
    const r = size * (0.008 + 0.004 * group + 0.011 * seed(i + 8));
    glow(c, px, y * h, r * 2, '#ff867c', vocals * 0.44);
    c.globalAlpha = 0.62 + 0.12 * group;
    fish(c, px, y * h, r, dir, phase + hop * 2.7, vocals);
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 63; i++) {
    const x = w * seed(i + 191),
      len = h * (0.05 + 0.24 * seed(i + 15)),
      sway = len * (0.16 + other * 0.53) * Math.sin(t * 0.4 + x * 0.015);
    c.strokeStyle = i % 3 ? '#0a454d' : '#0c6262';
    c.lineWidth = size * 0.006;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, h);
    c.bezierCurveTo(x - sway, h - len * 0.47, x + sway, h - len * 0.62, x + sway * 0.67, h - len);
    c.stroke();
    const strength = other * (0.6 + 0.4 * Math.sin(t * 0.7 + x * 0.01));
    glow(
      c,
      x + sway * 0.67,
      h - len,
      size * (0.018 + 0.036 * strength),
      i % 2 ? '#f25ca8' : '#52fdde',
      0.11 + strength + other * 0.21,
    );
  }
  for (let i = 0; i < 80; i++) {
    const p = (seed(i + 19) + t * (0.075 + seed(i) * 0.055)) % 1;
    const x = (0.11 + (i % 4) * 0.255 + 0.02 * Math.sin(p * 11 + i) + seed(i) * 0.04) * w;
    c.strokeStyle = 'rgba(180,244,255,' + (0.09 + drums * 0.76) + ')';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(x, h * (1 - p), size * (0.001 + seed(i) * 0.007), 0, tau);
    c.stroke();
  }
}
