import { reefImage } from '../sceneImage';
import { seed } from '../artSceneState';
import { glow, type Frame } from './foreground';
import { musicalPulse, type MusicalMotion } from '../musicalMotion';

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
// Paint into the current silhouette before adding the eyes and markings.
// A stronger light reveals the upper flank without washing out the belly.
function illuminate(c: Brush, top: number, bottom: number, intensity: number) {
  if (intensity <= 0) return;
  c.fillStyle = shade(
    c,
    top,
    bottom,
    `rgba(180,255,252,${0.64 * intensity})`,
    `rgba(92,212,242,${0.23 * intensity})`,
    '#4ab8ed00',
  );
  c.fill();
}
function flank(c: Brush, x: number, y: number, size: number, dir: number, tilt: number) {
  c.save();
  c.translate(x, y);
  c.scale(size * dir, size);
  c.rotate(tilt);
}
// A broad, flat head, five gill slits, a high first dorsal, and separate
// caudal lobes. Lateral tail strokes change the projected length of the peduncle.
function whaleShark(c: Brush, t: number, light: number, spots: number) {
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
  illuminate(c, -0.102, 0.065, light);
  c.save();
  c.clip();
  c.globalAlpha = 0.25 + spots * 0.75;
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
function ray(c: Brush, phase: number, light: number) {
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
  illuminate(c, -0.24 - wing, 0.15, light);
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
function queen(c: Brush, phase: number, light: number, scales: number) {
  const wave = Math.sin(phase);
  const tip = -0.59 + 0.065 * wave;
  // Yellow caudal fan, with a foreshortened trailing edge on each stroke.
  c.beginPath();
  c.moveTo(-0.29, 0);
  c.quadraticCurveTo(-0.45, -0.036, tip, -0.128);
  c.quadraticCurveTo(tip - 0.065, 0.004, tip, 0.124);
  c.quadraticCurveTo(-0.48, 0.07, -0.29, 0.034);
  c.fillStyle = shade(c, -0.13, 0.13, '#b08530', '#f7d752', '#edb839', '#a39037');
  c.fill();
  c.lineWidth = 0.004;
  c.strokeStyle = `hsl(43,100%,${56 + 35 * scales}%)`;
  for (let i = -5; i <= 5; i++) {
    c.beginPath();
    c.moveTo(-0.355, 0.013);
    c.lineTo(tip - 0.016, 0.022 * i);
    c.stroke();
  }
  // The dorsal and anal fins trail well past the tail stock.
  for (const side of [-1, 1]) {
    c.save();
    c.scale(1, side);
    c.beginPath();
    c.moveTo(0.12, -0.209);
    c.bezierCurveTo(-0.095, -0.359, -0.246, -0.297, -0.64, -0.248 + 0.035 * wave);
    c.quadraticCurveTo(-0.385, -0.217, -0.34, -0.024);
    c.lineTo(0.12, -0.209);
    c.fillStyle = shade(c, -0.31, -0.055, '#32aeed', '#274e8b', '#b3a036', '#f3bf43');
    c.fill();
    c.strokeStyle = `hsl(192,100%,${60 + 35 * light}%)`;
    c.lineWidth = 0.009;
    c.stroke();
    c.restore();
  }
  c.beginPath();
  c.moveTo(0.431, 0.035);
  c.bezierCurveTo(0.344, -0.054, 0.304, -0.265, 0.012, -0.257);
  c.bezierCurveTo(-0.21, -0.257, -0.279, -0.144, -0.373, -0.044);
  c.lineTo(-0.373, 0.045);
  c.bezierCurveTo(-0.227, 0.12, -0.232, 0.228, 0.038, 0.223);
  c.quadraticCurveTo(0.28, 0.22, 0.431, 0.035);
  c.fillStyle = shade(c, -0.255, 0.225, '#5dbac0', '#4b725e', '#396b73', '#80a37c', '#edc75b', '#65531c');
  c.fill();
  illuminate(c, -0.22, 0.2, light);
  c.save();
  c.clip();
  c.beginPath();
  for (let j = 0; j < 13; j++)
    for (let i = 0; i < 13; i++) {
      const x = -0.36 + i * 0.039 + (j % 2) * 0.019,
        y = -0.23 + 0.037 * j;
      c.moveTo(x, y);
      c.quadraticCurveTo(x - 0.024, y + 0.019, x, y + 0.038);
    }
  c.strokeStyle = `rgba(255,236,143,${0.12 + 0.88 * scales})`;
  c.lineWidth = 0.008;
  c.stroke();
  c.beginPath();
  c.moveTo(0.14, -0.194);
  c.quadraticCurveTo(0.241, 0.023, 0.113, 0.171);
  c.strokeStyle = '#203838aa';
  c.lineWidth = 0.013;
  c.stroke();
  c.strokeStyle = '#38c5f7';
  c.lineWidth = 0.006;
  c.stroke();
  // Blue-edged dark crown, ochre mask and a small catchlight.
  oval(c, 0.218, -0.19, 0.084, 0.055, '#29b6ee', 0.49);
  oval(c, 0.218, -0.19, 0.068, 0.04, '#0c3251', 0.49);
  oval(c, 0.327, -0.051, 0.047, 0.147, '#d4b74cca', -0.61);
  oval(c, 0.28, -0.067, 0.032, 0.032, '#e2be63');
  oval(c, 0.28, -0.067, 0.024, 0.025, '#081c2d');
  oval(c, 0.287, -0.077, 0.006, 0.006, '#ecffff');
  oval(c, 0.423, 0.044, 0.041, 0.024, '#58aece');
  c.restore();
  c.translate(0.138, 0.044);
  c.rotate(-0.43 + 0.29 * wave);
  c.beginPath();
  c.moveTo(0, -0.015);
  c.bezierCurveTo(-0.07, -0.071, -0.214, -0.065, -0.247, -0.043);
  c.quadraticCurveTo(-0.184, 0.078, 0, 0.021);
  c.fillStyle = shade(c, -0.065, 0.05, '#ffe17f6b', '#ffd840bd', '#b5843977');
  c.fill();
}

function outcrop(c: Brush, w: number, h: number, t: number, light: number) {
  const reef = reefImage.read();
  if (!reef) return;
  const height = Math.min(h * 0.72, Math.max(w * 0.31, h * 0.5));
  const width = w * 1.06;
  c.save();
  c.globalAlpha = 0.81 + 0.18 * light;
  c.drawImage(reef, -0.03 * w, h * 1.06 - height, width, height);
  c.restore();

  // A golden Atlantic trumpetfish hangs nose-down beside the sea rods.
  flank(
    c,
    w * (0.146 + 0.004 * Math.sin(t * 0.29)),
    h * 1.06 - height * (0.49 + 0.012 * Math.cos(t * 0.48)),
    Math.min(height, w * 0.46) * 0.41,
    1,
    0.086 * Math.sin(t * 0.32),
  );
  const skin = c.createLinearGradient(-0.031, 0, 0.031, 0);
  skin.addColorStop(0, '#785124');
  skin.addColorStop(0.52, `hsl(42,69%,${48 + 28 * light}%)`);
  skin.addColorStop(1, '#ffdf79');
  c.fillStyle = skin;
  c.beginPath();
  c.moveTo(-0.009, 0.344);
  c.lineTo(-0.014, 0.197);
  c.quadraticCurveTo(-0.049, 0.106, -0.009, -0.224);
  c.quadraticCurveTo(0.048, 0.009, 0.013, 0.196);
  c.lineTo(0.009, 0.344);
  c.fill();
  c.beginPath();
  c.moveTo(-0.008, -0.186);
  c.lineTo(-0.048, -0.286);
  c.quadraticCurveTo(-0.008, -0.311, 0.039, -0.289);
  c.fill();
  oval(c, 0.009, 0.169, 0.009, 0.01, '#142b39');
  oval(c, -0.013, -0.261, 0.007, 0.01, '#312b1d');
  for (let i = 0; i < 9; i++) oval(c, -0.008, -0.146 + i * 0.029, 0.013, 0.004, '#74531fa1');
  c.restore();
}
// Keep headroom for attacks even in a sustained, full mix.
export function waterLight(m: MusicalMotion) {
  return {
    ...m.levels,
    bass: 0.58 * m.levels.bass + 0.42 * musicalPulse(m, 'bass', 5),
    other: 0.66 * m.levels.other + 0.34 * musicalPulse(m, 'other', 5),
  };
}

// Each drum attack releases a small cluster into the diver's bubble trail.
// Anchor each cluster to its onset so it keeps its shape as older hits expire.
function exhale(c: Brush, w: number, h: number, unit: number, m: MusicalMotion) {
  const hits = m.gestures.drums;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.strokeStyle = '#a9faff';
  c.fillStyle = '#f4ffff';
  for (let i = 0; i < hits.count; i++) {
    const age = m.time - hits.times[i];
    if (age >= 0.8) continue;
    const strength = hits.strengths[i];
    const origin = hits.times[i] * 113;
    const x = w * (0.73 + 0.12 * (seed(origin) - 0.5));
    c.globalAlpha = strength * (1 - age / 0.8) ** 2;
    for (let j = 0; j < 9; j++) {
      const id = origin + j * 7;
      const dx = (seed(id + 1) - 0.5) * (0.058 + age * 0.26) + 0.013 * Math.sin(age * 7 + j);
      const y = h * (0.89 - age * (0.31 + 0.23 * seed(id + 2)) - 0.037 * seed(id));
      const r = unit * (0.003 + 0.011 * seed(id + 3)) * (0.55 + strength * 0.55 + age);
      c.lineWidth = Math.max(0.6, r * 0.16);
      c.beginPath();
      c.ellipse(x + dx * unit, y, r, 0.86 * r, dx * 4, 0, tau);
      c.stroke();
      c.beginPath();
      c.arc(x + dx * unit - 0.28 * r, y - 0.45 * r, r * 0.21, 0, tau);
      c.fill();
    }
  }
  c.restore();
}

// Swim paths, fin cycles and breathing use only scene time and each animal's
// phase. The same poses are visible in silence, during hits and on seeks.
export function swimmers(
  c: Brush,
  w: number,
  h: number,
  t: number,
  scuba: boolean,
  lighting: { bass: number; voice: number; beat: number; glint: number },
) {
  const { bass, voice, beat, glint } = lighting;
  const unit = Math.min(h, w * 0.81);
  if (scuba) {
    c.save();
    c.translate(w * 0.5, h * 0.5);
    c.rotate(0.009 * Math.sin(t * 0.13));
    c.translate(-w * 0.5 + unit * 0.012 * Math.sin(0.21 * t), -h * 0.5 + unit * 0.01 * Math.cos(0.25 * t));
  }
  // A shared current holds the school together. Give each dart a slightly
  // different stroke rate and let the bass catch the silver on its flank.
  const silver = 0.74 * bass + 0.26 * voice;
  const color = scuba ? `hsl(201,95%,${57 + 37 * silver}%)` : `hsl(192,68%,${67 + 31 * silver}%)`;
  for (let group = 0; group < 3; group++) {
    const dir = group === 1 ? -1 : 1;
    const u = ((t * 0.016 + group * 0.57 + 0.39) % 1.71) - 0.36;
    const cx = dir === 1 ? u : 1 - u;
    for (let i = 0; i < 28; i++) {
      const phase = i * 0.79 + group;
      const lateral = (seed(i + 31 * group) - 0.5) * 0.51;
      const sway = t * 0.26 + phase + lateral * 3;
      const x = cx + lateral + 0.009 * Math.sin(sway);
      const current = t * 0.156 + 5 * x;
      const y = 0.23 + 0.22 * group + (seed(i + 74) - 0.5) * 0.12 + 0.047 * Math.sin(current) + 0.009 * Math.sin(sway);
      const length = unit * (0.016 + 0.019 * seed(i + 11) + group * 0.003);
      const tilt = 0.13 * Math.cos(current) + 0.07 * Math.cos(sway);
      const tail = phase + t * (2.85 + 0.86 * seed(i + 67)) + 0.4 * Math.sin(sway);
      flank(c, x * w, y * h, length, dir, tilt);
      c.globalAlpha = 0.39 + group * 0.12 + silver * 0.36;
      dart(c, tail, color);
      c.restore();
    }
  }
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
      ray(c, t * (0.71 + 0.07 * i) + i, 0.73 * bass + 0.27 * voice);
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
      h * ((returning ? 0.57 : 0.458) + 0.062 * Math.sin(t * 0.137)),
      unit * (returning ? 0.63 : 0.89),
      returning ? -1 : 1,
      0.043 * Math.sin(0.17 * t),
    );
    whaleShark(c, t, 0.67 * voice + 0.33 * bass, 0.72 * glint + 0.28 * beat);
    c.restore();
    // Soft translucent moon jellies drift in the near water.
    for (let i = 0; i < 5; i++) {
      const x = w * (0.12 + 0.18 * i + 0.039 * Math.sin(0.11 * t + i));
      const cycle = t * (1.21 + 0.37 * seed(i + 16)) + i * 2.39;
      const pump = (0.5 + 0.5 * Math.sin(cycle)) ** 2;
      const y = h * (0.787 + 0.069 * Math.sin(t * 0.29 + i * 4.6)) - unit * 0.013 * Math.sin(cycle - 0.65);
      const r = unit * (0.021 + 0.028 * seed(i + 68));
      const bell = r * (1 - 0.21 * pump);
      glow(c, x, y, r * 2.6, '#a989ff', 0.31 * beat);
      c.strokeStyle = 'rgba(217,183,253,' + (0.32 + 0.49 * beat) + ')';
      c.lineWidth = r * 0.023;
      for (let j = 0; j < 9; j++) {
        c.beginPath();
        for (let k = 0; k < 15; k++) {
          const u = k / 14;
          c.lineTo(
            x + bell * (j - 4) * 0.18 + r * 0.27 * u * Math.sin(t * 1.02 - u * 6 + j * 0.49),
            y + u * r * (1.4 + seed(j + i) * 1.27),
          );
        }
        c.stroke();
      }
      c.beginPath();
      c.ellipse(x, y, bell, r * (0.71 + 0.25 * pump), 0, Math.PI, tau);
      for (let j = 1; j <= 6; j++)
        c.quadraticCurveTo(x + bell * (1.167 - j / 3), y + 0.24 * r, x + bell * (1 - j / 3), y);
      c.fillStyle = shade(c, y - r, y, '#b28cfe24', '#e9d8ff47', '#a789ef67');
      c.fill();
      c.lineWidth = Math.max(0.75, r * 0.052);
      c.strokeStyle = 'rgba(245,220,255,' + (0.11 + 0.86 * beat) + ')';
      c.stroke();
    }
  } else {
    for (let i = 0; i < 5; i++) {
      if (i === 3) outcrop(c, w, h, t, 0.24 * voice + 0.76 * glint);
      const dir = i % 2 ? 1 : -1;
      const u = ((t * (0.024 + i * 0.001) + 0.27 * i) % 1.55) - 0.26;
      const x = w * (dir === 1 ? u : 1 - u);
      const glide = t * 0.37 + i;
      const y = h * (0.35 + i * 0.105 + 0.069 * Math.sin(glide));
      flank(c, x, y, unit * (0.081 + i * 0.029), dir, 0.17 * Math.cos(glide));
      c.globalAlpha = 0.44 + 0.11 * i;
      const stroke = t * (2.46 - 0.17 * i) + i + 0.46 * Math.sin(glide);
      queen(c, stroke, 0.59 * voice + 0.41 * bass, 0.61 * glint + 0.39 * beat);
      c.restore();
    }
    c.restore();
  }
}

export function tank({ c, w, h, t, m, kick }: Frame, scuba: boolean) {
  const { drums, vocals, bass, other } = m.levels;
  const beat = Math.max(kick, drums * 0.67);
  const glint = Math.min(1, other * 1.1 + m.texture[2] * 0.48);
  const unit = Math.min(h, w * 0.81);
  swimmers(c, w, h, t, scuba, { bass, voice: 0.55 * vocals + 0.45 * m.vocalLight, beat, glint });
  if (scuba) exhale(c, w, h, unit, m);
  // Moving glints wash across the silhouettes as well as the open water.
  c.save();
  c.globalCompositeOperation = 'lighter';
  const cx = w * 0.5 + h * 0.25;
  const spill = c.createLinearGradient(0, 0, 0, h);
  spill.addColorStop(0, '#dcfff7');
  spill.addColorStop(0.68, '#51e7fa54');
  spill.addColorStop(1, '#288fe500');
  c.fillStyle = spill;
  for (let i = -3; i <= 3; i++) {
    const lateral = i * 0.23 + 0.07 * Math.cos(t * 0.15 + i);
    c.globalAlpha = (0.009 + 0.12 * m.vocalLight + 0.068 * beat) * (0.7 + 0.3 * Math.cos(i * 4 + t * 0.4));
    c.beginPath();
    c.moveTo(cx + h * lateral * 0.51, 0);
    c.lineTo(cx + h * (lateral * 0.51 + 0.035), 0);
    c.lineTo(cx + h * (lateral * 1.58 + 0.139), h);
    c.lineTo(cx + h * lateral * 1.58, h);
    c.fill();
  }
  c.restore();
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
