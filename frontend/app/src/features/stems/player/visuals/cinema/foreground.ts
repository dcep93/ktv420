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
    glow(c, x, -0.077, 0.014 + beat * 0.018, '#ff924a', 0.19 + beat * 0.61);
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
  glow(c, 0.077, -0.069, 0.055, '#ff9448', m.vocalLight * 0.49);
  c.fillStyle = 'rgba(255,204,137,' + (0.16 + 0.84 * m.vocalLight) + ')';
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
    const a = t * 0.043 + (tau * i) / 18,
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
    glow(c, x, y, 0.029, '#ffc78e', m.levels.other * (0.68 + 0.32 * Math.sin(i - t * 0.58)));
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
