import { seed } from '../artSceneState';
import type { Frame } from './foreground';

type Brush = CanvasRenderingContext2D;
const tau = Math.PI * 2;
function oval(c: Brush, x: number, y: number, w: number, h: number, paint: string | CanvasGradient, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, tau);
  c.fillStyle = paint;
  c.fill();
}
function shade(c: Brush, y: number, y2: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, y, 0, y2);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
function flank(c: Brush, x: number, y: number, size: number, dir: number, tilt: number) {
  c.save();
  c.translate(x, y);
  c.scale(size * dir, size);
  c.rotate(tilt);
}
// A broad, flat head, five gill slits, a high first dorsal, and separate
// caudal lobes. Lateral tail strokes change the projected length of the peduncle.
function whaleShark(c: Brush, t: number, light: number) {
  const sweep = Math.sin(t * 0.92);
  const tail = -0.54 + 0.055 * sweep * sweep;
  const skin = shade(c, -0.099, 0.088, '#387b96', '#184663', '#153852', '#6699ac', '#c0dee1');
  c.fillStyle = '#134062';
  c.beginPath();
  c.moveTo(-0.06, -0.053);
  c.quadraticCurveTo(-0.13, -0.118, -0.157, -0.195);
  c.quadraticCurveTo(-0.184, -0.146, -0.174, -0.052);
  c.fill();
  c.beginPath();
  c.moveTo(-0.31, -0.031);
  c.lineTo(-0.367, -0.085);
  c.lineTo(-0.39, -0.021);
  c.fill();
  c.beginPath();
  c.moveTo(tail + 0.03, -0.021);
  c.bezierCurveTo(tail - 0.035, -0.058, tail - 0.069, -0.16, tail - 0.107, -0.181);
  c.bezierCurveTo(tail - 0.097, -0.076, tail - 0.058, -0.034, tail - 0.068, 0.008);
  c.quadraticCurveTo(tail - 0.082, 0.104, tail - 0.133, 0.137);
  c.quadraticCurveTo(tail - 0.075, 0.134, tail + 0.027, 0.018);
  c.fill();
  c.beginPath();
  c.moveTo(0.449, 0.018);
  c.bezierCurveTo(0.446, -0.085, 0.145, -0.124, -0.067, -0.091);
  c.bezierCurveTo(-0.29, -0.06, -0.31, -0.038, tail, -0.02);
  c.lineTo(tail, 0.022);
  c.bezierCurveTo(-0.338, 0.031, -0.25, 0.047, -0.071, 0.084);
  c.bezierCurveTo(0.135, 0.121, 0.371, 0.102, 0.449, 0.018);
  c.closePath();
  c.fillStyle = skin;
  c.fill();
  c.save();
  c.clip();
  c.globalAlpha *= 0.49 + light * 0.32;
  c.fillStyle = '#a4e1e4';
  c.beginPath();
  for (let i = 0; i < 41; i++) {
    const x = -0.49 + i * 0.023;
    for (let j = 0; j < 6; j++) {
      const y = -0.083 + j * 0.021 + 0.005 * Math.sin(i * 0.38 + j * 2.8);
      const dx = x + 0.011 * (j % 2) + 0.006 * seed(i * 7 + j);
      const r = 0.0019 + 0.0027 * seed(i * 13 + j);
      c.moveTo(dx + r, y);
      c.arc(dx, y, r, 0, tau);
    }
  }
  c.fill();
  for (let j = 0; j < 4; j++) {
    c.strokeStyle = '#beeef04a';
    c.lineWidth = 0.003;
    c.beginPath();
    c.moveTo(tail, -0.013 + j * 0.009);
    c.quadraticCurveTo(-0.05, j * 0.024 - 0.056, 0.302, j * 0.019 - 0.063);
    c.stroke();
  }
  c.restore();
  c.strokeStyle = '#0d324a';
  c.lineWidth = 0.004;
  for (let j = 0; j < 5; j++) {
    const x = 0.139 + j * 0.014;
    c.beginPath();
    c.moveTo(x, -0.025);
    c.quadraticCurveTo(x - 0.022, 0.018, x, 0.057);
    c.stroke();
  }
  c.beginPath();
  c.moveTo(0.137, 0.026);
  c.quadraticCurveTo(0.075, 0.119, -0.08, 0.17 + 0.035 * sweep);
  c.quadraticCurveTo(0.008, 0.091, 0.018, 0.038);
  c.fillStyle = shade(c, 0.029, 0.17, '#184867', '#10304e');
  c.fill();
  oval(c, 0.369, -0.003, 0.009, 0.008, '#80b8c4');
  oval(c, 0.37, -0.003, 0.005, 0.005, '#041627');
  c.beginPath();
  c.moveTo(0.413, 0.021);
  c.lineTo(0.448, 0.016);
  c.stroke();
}
function ray(c: Brush, phase: number) {
  const wing = 0.2 * Math.sin(phase);
  c.strokeStyle = '#082a45';
  c.lineWidth = 0.005;
  c.beginPath();
  c.moveTo(-0.13, 0);
  c.quadraticCurveTo(-0.46, -0.058, -0.8, 0.048 * Math.sin(phase - 0.7));
  c.stroke();
  c.beginPath();
  c.moveTo(0.19, -0.042);
  c.bezierCurveTo(0.085, -0.16, -0.14, -0.27 - wing, -0.29, -0.24 - wing);
  c.quadraticCurveTo(-0.115, -0.108, -0.257, 0.015);
  c.lineTo(-0.09, 0.066);
  c.quadraticCurveTo(-0.19, 0.13, -0.268, 0.238 + wing);
  c.quadraticCurveTo(0.046, 0.192 + wing, 0.19, 0.039);
  c.quadraticCurveTo(0.293, 0.099, 0.26, 0.031);
  c.quadraticCurveTo(0.19, 0.022, 0.196, -0.011);
  c.quadraticCurveTo(0.251, -0.012, 0.266, -0.082);
  c.closePath();
  c.fillStyle = shade(c, -0.17, 0.164, '#14445e', '#062840', '#638da3', '#09283e');
  c.fill();
}
function dart(c: Brush, phase: number, color: string) {
  const span = 0.22 + 0.085 * Math.sin(phase);
  c.beginPath();
  c.moveTo(-0.39, 0);
  c.lineTo(-0.77, -span);
  c.lineTo(-0.66, 0);
  c.lineTo(-0.77, span);
  c.fillStyle = color;
  c.fill();
  c.beginPath();
  c.moveTo(-0.58, 0);
  c.bezierCurveTo(-0.19, -0.18, 0.18, -0.32, 0.53, 0);
  c.bezierCurveTo(0.22, 0.26, -0.19, 0.13, -0.58, 0);
  c.fillStyle = shade(c, -0.16, 0.19, '#144377', color, '#bce9ef', '#437dad');
  c.fill();
  oval(c, 0.327, -0.029, 0.036, 0.037, '#052134');
}
function queen(c: Brush, phase: number) {
  const yellow = '#f9cf42';
  // Queen angelfish have a yellow tail and a blue-edged dark crown.
  c.beginPath();
  c.moveTo(-0.32, -0.055);
  c.quadraticCurveTo(-0.7, -0.43, -0.65 + 0.066 * Math.sin(phase), 0.186);
  c.lineTo(-0.32, 0.08);
  c.fillStyle = yellow;
  c.fill();
  c.beginPath();
  c.moveTo(0.45, 0.007);
  c.bezierCurveTo(0.23, -0.47, -0.078, -0.393, -0.518, -0.408);
  c.quadraticCurveTo(-0.327, -0.182, -0.378, -0.046);
  c.lineTo(-0.38, 0.049);
  c.quadraticCurveTo(-0.313, 0.21, -0.558, 0.396);
  c.bezierCurveTo(-0.13, 0.274, 0.133, 0.49, 0.45, 0.007);
  c.fillStyle = shade(c, -0.38, 0.36, '#1dabfa', '#174677', '#26a39e', '#f6cf35', '#37749a');
  c.fill();
  c.strokeStyle = '#79ddff';
  c.lineWidth = 0.018;
  c.stroke();
  c.save();
  c.clip();
  c.beginPath();
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 8; i++) {
      const x = -0.35 + i * 0.068 + (j % 2) * 0.034,
        y = -0.255 + 0.078 * j;
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 0.031, y + 0.038, x + 0.063, y);
    }
  c.strokeStyle = '#ffdb5996';
  c.lineWidth = 0.009;
  c.stroke();
  c.restore();
  oval(c, 0.213, -0.23, 0.093, 0.062, '#35c6ff', 0.54);
  oval(c, 0.213, -0.23, 0.066, 0.04, '#042348', 0.54);
  oval(c, 0.274, -0.089, 0.05, 0.05, yellow);
  oval(c, 0.278, -0.089, 0.032, 0.032, '#081c40');
  oval(c, 0.038, 0.062, 0.163, 0.065, '#ffe14cbb', -0.28 + 0.23 * Math.sin(phase));
  oval(c, 0.439, 0.015, 0.036, 0.024, '#51cbff');
}

function coral(c: Brush, t: number, light: number, side: number) {
  c.save();
  c.rotate(side < 0 ? 0.23 : -0.36);
  c.scale(side < 0 ? 0.77 : 1, 0.92);
  // A sea fan, branching from a single holdfast.
  c.strokeStyle = '#993f69';
  c.lineCap = 'round';
  for (let i = 0; i < 23; i++) {
    const a = (i / 22) * 2.5 - 1.25,
      r = 0.8 + 0.2 * seed(i);
    const x = Math.sin(a) * r,
      y = -Math.cos(a) * r;
    c.lineWidth = 0.019;
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(x * 0.22, -0.33, x, y);
    c.stroke();
    c.beginPath();
    c.lineWidth = 0.006;
    for (let j = 0; j < 10; j++) {
      const u = j * 0.072 + 0.23;
      const dx = x * u * (0.44 + 0.56 * u),
        dy = -0.66 * u * (1 - u) + y * u * u;
      c.moveTo(dx, dy);
      c.quadraticCurveTo(dx + 0.09, dy - 0.035, dx + 0.092, dy - 0.134);
      c.moveTo(dx, dy);
      c.lineTo(dx - 0.062, dy - 0.07);
    }
    c.strokeStyle = i % 2 ? '#fa9671' : '#dd6788';
    c.stroke();
    c.strokeStyle = '#9f486e';
  }
  c.restore();
  if (side === 1) {
    // A loose colony of tube sponges, anchored behind the boulder corals.
    for (let i = 0; i < 10; i++) {
      const x = -0.86 + 0.071 * i + 0.056 * seed(i + 43),
        y = -0.095 - 0.28 * seed(i + 18),
        r = 0.033 + 0.041 * seed(i + 8);
      c.save();
      c.translate(x, 0);
      c.rotate(0.32 * (x + 0.53) + 0.14 * Math.sin(i));
      c.fillStyle = shade(c, y, 0.1, '#efac68', '#ac4566', '#392952');
      c.beginPath();
      c.moveTo(-r, y);
      c.bezierCurveTo(-r * 0.76, y * 0.5, -1.55 * r, -0.09, -1.18 * r, 0.07);
      c.quadraticCurveTo(0, 0.12, r, 0.07);
      c.lineTo(r, y);
      c.fill();
      oval(c, 0, y, r, 0.027, '#ffd680');
      oval(c, 0, y, r * 0.71, 0.017, '#751f44');
      c.restore();
    }
  } else {
    // Sparse, branching staghorns on the shallower outcrop.
    for (let i = 0; i < 12; i++) {
      const x = -1.11 + i * 0.092,
        y = -0.12 - 0.39 * seed(i + 31);
      c.strokeStyle = i % 2 ? '#af6f38' : '#c49253';
      c.beginPath();
      c.lineWidth = 0.044;
      c.moveTo(x * 0.59, 0.03);
      c.quadraticCurveTo(x, y * 0.41, x, y);
      c.stroke();
      for (let j = 0; j < 5; j++) {
        const s = j % 2 ? -1 : 1;
        c.beginPath();
        c.lineWidth = 0.023;
        c.moveTo(x, y + 0.042 * j);
        c.quadraticCurveTo(x + 0.103 * s, y + 0.04 * j, x + 0.13 * s, y + 0.05 * j - 0.111);
        c.stroke();
        oval(c, x + 0.13 * s, y + 0.05 * j - 0.111, 0.014, 0.021, '#ffdaa0');
      }
    }
  }
  for (let i = 0; i < 19; i++) {
    const x = seed(23 + i * side) * 2.36 - 1.17,
      y = seed(i + 61) * 0.21,
      r = 0.081 + seed(i) * 0.117;
    const g = c.createRadialGradient(x - r * 0.3, y - r * 0.6, 0, x, y, r);
    g.addColorStop(0, i % 2 ? '#e6a558' : '#64b498');
    g.addColorStop(1, '#133f54');
    oval(c, x, y, r, r, g);
    c.lineWidth = 0.012;
    c.strokeStyle = '#4c524b91';
    c.beginPath();
    for (let j = 0; j < 56; j++) {
      const angle = j * 0.48,
        d = r * (0.13 + j * 0.013 + 0.037 * Math.sin(j * 3));
      c.lineTo(x + d * Math.cos(angle), y + d * Math.sin(angle));
    }
    c.stroke();
  }
  if (side === 1) return;
  c.save();
  c.translate(-0.27, 0);
  c.strokeStyle = '#f1ce6b';
  c.lineWidth = 0.014;
  for (let i = 0; i < 14; i++) {
    const x = 0.28 + 0.043 * i;
    c.beginPath();
    c.moveTo(x, 0);
    c.bezierCurveTo(x + 0.15, -0.26, x - 0.08, -0.49, x + 0.07 * Math.sin(t * 0.28 + i), -0.63 - 0.26 * seed(i));
    c.stroke();
  }
  // An Atlantic trumpetfish suspended nose-down among the sea rods.
  c.save();
  c.translate(0.56 + 0.028 * Math.sin(t * 0.29), -0.59 + 0.021 * Math.cos(t * 0.48));
  c.rotate(0.086 * Math.sin(t * 0.32));
  oval(c, 0, 0, 0.037, 0.246, 'hsl(39,49%,' + (48 + light * 12) + '%)');
  c.fillStyle = '#e6c065';
  c.fillRect(-0.013, 0.183, 0.026, 0.166);
  c.beginPath();
  c.moveTo(0, -0.193);
  c.lineTo(-0.046, -0.307);
  c.lineTo(0.046, -0.307);
  c.fill();
  oval(c, 0.009, 0.173, 0.012, 0.012, '#142b39');
  for (let i = 0; i < 9; i++) oval(c, -0.008, -0.17 + i * 0.032, 0.02, 0.005, '#7a6a3a99');
  c.restore();
  c.restore();
}
export function tank({ c, w, h, t, m }: Frame, scuba: boolean) {
  const { drums, bass, vocals, other } = m.levels;
  const unit = Math.min(h, w * 0.81);
  if (scuba) {
    c.save();
    c.translate(w * 0.5, h * 0.5);
    c.rotate(0.009 * Math.sin(t * 0.13));
    c.translate(-w * 0.5 + unit * 0.012 * Math.sin(0.21 * t), -h * 0.5 + unit * 0.01 * Math.cos(0.25 * t));
  }
  // Individual tails move quickly. School paths, heading and body height
  // depend on transport time, with only a few pixels of musical displacement.
  for (let group = 0; group < 3; group++) {
    const dir = group === 1 ? -1 : 1;
    const u = ((t * 0.016 + group * 0.57 + 0.39) % 1.71) - 0.36;
    const cx = dir === 1 ? u : 1 - u;
    for (let i = 0; i < 28; i++) {
      const phase = i * 0.79 + group;
      const lateral = (seed(i + 31 * group) - 0.5) * 0.51;
      const x = cx + lateral;
      const wave = Math.sin(t * 0.26 + phase + lateral * 3);
      const y = 0.23 + 0.22 * group + (seed(i + 74) - 0.5) * 0.12 + 0.047 * Math.sin(t * 0.156 + 5 * x) + 0.009 * wave;
      const length = unit * (0.016 + 0.019 * seed(i + 11) + group * 0.003);
      c.globalAlpha = 0.41 + group * 0.14;
      flank(c, x * w, y * h, length, dir, 0.084 * wave);
      dart(c, phase + t * 3.28 + drums * 0.26, scuba ? '#55bcff' : '#bde4ed');
      c.restore();
    }
  }
  c.globalAlpha = 1;
  if (!scuba) {
    for (let i = 0; i < 3; i++) {
      const x = w * (1.32 - ((t * 0.013 + i * 0.58) % 1.74));
      flank(
        c,
        x,
        h * (0.154 + i * 0.113 + 0.079 * Math.sin(i + t * 0.16)),
        unit * (0.32 + 0.127 * i),
        -1,
        0.11 * Math.sin(t * 0.28 + i),
      );
      c.globalAlpha = 0.61;
      ray(c, t * 0.78 + i + 0.11 * bass);
      c.restore();
    }
    // Alternate passes at different depths so the animal can leave the frame
    // completely before swimming back, including on portrait screens.
    const overhang = (unit * 0.64) / w;
    const path = 1 + 2 * overhang;
    const distance = t * 0.014 + 0.32 + overhang;
    const returning = Math.floor(distance / path) % 2 === 1;
    const offset = (distance % path) - overhang;
    const x = (returning ? 1 - offset : offset) * w;
    flank(
      c,
      x,
      h * ((returning ? 0.57 : 0.458) + 0.062 * Math.sin(t * 0.137) + 0.004 * bass),
      unit * (returning ? 0.63 : 0.89),
      returning ? -1 : 1,
      0.043 * Math.sin(0.17 * t),
    );
    whaleShark(c, t, other);
    c.restore();
    // Soft translucent moon jellies drift in the near water.
    for (let i = 0; i < 5; i++) {
      const x = w * (0.12 + 0.18 * i + 0.039 * Math.sin(0.11 * t + i));
      const y = h * (0.787 + 0.069 * Math.sin(t * 0.29 + i * 4.6) + 0.004 * drums);
      const r = unit * (0.021 + 0.028 * seed(i + 68)) * (1 + 0.07 * Math.sin(t * 1.46 + i));
      c.strokeStyle = '#d9b7fd5e';
      c.lineWidth = r * 0.023;
      for (let j = 0; j < 9; j++) {
        c.beginPath();
        for (let k = 0; k < 15; k++) {
          const u = k / 14;
          c.lineTo(
            x + r * ((j - 4) * 0.18 + 0.27 * u * Math.sin(t * 1.02 - u * 6 + j * 0.49)),
            y + u * r * (1.4 + seed(j + i) * 1.27),
          );
        }
        c.stroke();
      }
      c.beginPath();
      c.ellipse(x, y, r, r * (0.71 + 0.093 * Math.sin(t * 1.46 + i)), 0, Math.PI, tau);
      for (let j = 1; j <= 6; j++) c.quadraticCurveTo(x + r * (1.167 - j / 3), y + 0.24 * r, x + r * (1 - j / 3), y);
      c.fillStyle = shade(c, y - r, y, '#b28cfe24', '#e9d8ff47', '#a789ef67');
      c.fill();
    }
  } else {
    for (const side of [-1, 1]) {
      const size = unit * (side === 1 ? 0.395 : 0.32);
      flank(
        c,
        side < 0 ? w * 0.114 : w * 0.945,
        h * (side === 1 ? 0.95 : 0.912),
        size,
        side,
        Math.sin(t * 0.17) * (0.03 + 0.033 * bass),
      );
      coral(c, t + side, other, side);
      c.restore();
    }
    for (let i = 0; i < 5; i++) {
      const dir = i % 2 ? 1 : -1;
      const u = ((t * (0.024 + i * 0.001) + 0.27 * i) % 1.55) - 0.26;
      const x = w * (dir === 1 ? u : 1 - u);
      const y = h * (0.35 + i * 0.105 + 0.069 * Math.sin(i + t * 0.37) + 0.006 * drums);
      flank(c, x, y, unit * (0.081 + i * 0.029), dir, 0.109 * Math.cos(t * 0.37 + i));
      queen(c, t * 2.47 + i);
      c.restore();
    }
    c.restore();
  }
  // A sparse column of bubbles comes up from below the diver's shoulder.
  for (let i = 0; i < (scuba ? 27 : 13); i++) {
    const u = (t * (0.052 + 0.03 * seed(i)) + seed(i + 26)) % 1;
    const x = w * (0.69 + 0.074 * seed(i + 17) + 0.025 * Math.sin(i + u * 8));
    const y = h * (1.03 - 1.13 * u),
      r = unit * (0.001 + 0.009 * u * seed(i + 3));
    c.strokeStyle = 'rgba(197,246,255,' + (0.14 + 0.14 * other + 0.061 * vocals) + ')';
    c.lineWidth = Math.max(0.48, r * 0.15);
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.stroke();
  }
}
