import { seed } from '../artSceneState';
import { flank, oval, shade, tau, type Brush } from './oceanBrush';
import { blueTang, frenchAngel, goatfish, sergeant, trunkfish, type DiveLight } from './reefFish';
import { wreckSize } from './water';

// Local coordinates run from the diver's mask to the tips of the fins.
function diver(c: Brush, t: number, x: number, y: number, size: number, { voice, beat }: DiveLight) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const suit = '#083245',
    sun = `hsl(179,62%,${48 + 36 * voice}%)`;
  function line(x0: number, y0: number, x1: number, y1: number, width: number, color: string | CanvasGradient) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(x1, y1);
    c.stroke();
  }
  // Opposing hip, knee and ankle angles, with a lag at the flexible blade.
  for (const side of [-1, 1]) {
    const a = t * 1.29 + side * Math.PI * 0.5;
    c.save();
    c.translate(0.385, 0.044);
    c.rotate(0.09 + 0.31 * Math.sin(a));
    const color = side === 1 ? suit : '#13516a';
    line(0, 0, 0.19, 0, 0.084, color);
    c.translate(0.19, 0);
    c.rotate(-0.67 + 0.24 * Math.sin(a - 0.91));
    line(0, 0, 0.178, 0, 0.054, color);
    c.translate(0.178, 0);
    c.rotate(0.39 + 0.22 * Math.sin(a - 1.78));
    line(-0.021, 0, 0.08, 0, 0.047, color);
    c.beginPath();
    c.moveTo(0.02, -0.02);
    c.quadraticCurveTo(0.14, -0.024, 0.277, -0.041);
    c.lineTo(0.291, 0.008);
    c.quadraticCurveTo(0.11, 0.019, 0.031, 0.019);
    c.fillStyle = color;
    c.fill();
    line(0.074, -0.012, 0.26, -0.024, 0.009, side === 1 ? '#efc44e' : '#3a8797');
    c.restore();
  }
  line(0.14, 0.009, 0.397, 0.046, 0.119, suit);
  oval(c, 0.246, 0.002, 0.143, 0.093, '#0a263b', 0.1);
  line(0.129, -0.089, 0.334, -0.066, 0.066, shade(c, -0.12, -0.04, sun, '#518397', '#11374b'));
  line(0.216, -0.122, 0.211, -0.048, 0.025, suit);
  line(0.114, -0.091, 0.083, -0.102, 0.019, '#2b5262');
  oval(c, 0.056, -0.031, 0.058, 0.059, suit, -0.3);
  line(0.004, -0.044, 0.037, -0.034, 0.034, '#071f2e');
  line(0.001, -0.051, 0.018, -0.044, 0.011, sun);
  oval(c, 0.017, 0.017, 0.023, 0.021, '#0b1b33');
  c.beginPath();
  c.moveTo(0.013, 0.018);
  c.bezierCurveTo(0.088, 0.114, 0.176, 0.03, 0.1, -0.091);
  c.lineWidth = 0.009;
  c.strokeStyle = '#0b2735';
  c.stroke();
  line(0.202, 0.018, 0.132, 0.118, 0.049, suit);
  line(0.132, 0.118, 0.011, 0.099, 0.034, suit);
  line(0.013, 0.099, -0.026, 0.106, 0.023, '#285060');
  line(0.18, 0.031, 0.141, 0.081, 0.009, '#f2bd41');
  c.restore();
  // Each exhalation trails the previous position of the regulator.
  c.save();
  c.lineWidth = Math.max(0.5, size * 0.0035);
  for (let i = 0; i < 25; i++) {
    const age = (t * 0.266 + seed(i + 27) * 0.27) % 1;
    const bx = x + size * (0.16 * age + (0.03 + 0.22 * age) * (seed(i) - 0.5) + 0.022 * Math.sin(i + age * 8));
    const by = y - size * age * (1.64 + seed(i + 37) * 0.49);
    const r = size * (0.003 + seed(i + 63) * 0.011) * (1 + age);
    c.strokeStyle = `rgba(214,255,255,${(0.41 + 0.52 * beat) * (1 - age)})`;
    c.beginPath();
    c.arc(bx, by, r, 0, tau);
    c.stroke();
    oval(c, bx - 0.25 * r, by - 0.46 * r, r * 0.28, r * 0.2, `rgba(255,255,233,${(0.59 + 0.39 * beat) * (1 - age)})`);
  }
  c.restore();
}

function garden(c: Brush, w: number, h: number, unit: number, t: number, light: DiveLight) {
  // Burrows stay fixed. The nearer eels stand taller, with their heads
  // angled into a travelling current shared across the sand flat.
  const count = 24;
  for (let i = 0; i < count; i++) {
    const row = i / count,
      x = w * (0.24 + 0.53 * seed(i + 185)),
      y = h - unit * (0.14 - 0.119 * row);
    const length = unit * (0.048 + 0.094 * row) * (0.64 + 0.36 * seed(i + 110));
    const base = length * 0.039;
    const sway = 0.2 * Math.sin(t * 0.64 + (x / unit) * 3) + 0.083 * Math.sin(i + t * 0.91);
    const tip = length * (0.28 + sway),
      dy = -length * (0.87 + 0.1 * Math.cos(t * 0.37 + i));
    oval(c, x - length * 0.19, y, length * 0.25, base * 0.52, '#26596638', 0.048);
    oval(c, x, y, base * 1.69, base * 0.53, '#4b5143ab');
    c.save();
    c.translate(x, y);
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(0, dy * 0.37, tip - length * 0.25, dy, tip, dy);
    c.lineWidth = base * 1.42;
    c.strokeStyle = shade(c, 0, dy, '#848562', '#537375', '#193f4e');
    c.stroke();
    c.lineWidth = base * 0.46;
    c.strokeStyle = `hsl(47,46%,${61 + 24 * light.glint}%)`;
    c.stroke();
    oval(c, tip, dy, base * 1.32, base * 0.96, '#beba89', 0.11);
    oval(c, tip + 0.29 * base, dy - base * 0.2, base * 0.42, base * 0.42, '#092338');
    c.restore();
  }
}

function moray(c: Brush, w: number, h: number, t: number, { bass, glint }: DiveLight) {
  const size = wreckSize(w, h);
  c.save();
  c.translate(size.width * 0.16, h - size.height * 0.36);
  c.scale(size.width * 0.047, size.height * 0.092);
  c.beginPath();
  c.ellipse(0, 0, 1, 1, -0.08, 0, tau);
  c.clip();
  const peek = 0.5 + 0.5 * Math.sin(t * 0.21);
  c.translate(-0.61 + 0.665 * peek, 0.24 - 0.31 * peek + 0.048 * Math.cos(0.64 * t));
  c.rotate(-0.16);
  c.beginPath();
  c.moveTo(-1, 1.25);
  c.bezierCurveTo(-0.86, -0.73, 0.44, -0.59, 0.65, -0.13);
  c.quadraticCurveTo(0.72, 0.036, 0.15, 0.047);
  c.lineTo(0.56, 0.105 + 0.093 * Math.sin(t * 1.67));
  c.bezierCurveTo(0.5, 0.35, -0.41, 0.061, -0.48, 1.31);
  c.fillStyle = shade(c, -0.42, 0.47, `hsl(76,53%,${34 + 19 * glint}%)`, '#416840', '#1e4438', '#0b302f');
  c.fill();
  c.save();
  c.clip();
  for (let i = 0; i < 29; i++) oval(c, -0.74 + seed(i + 52) * 1.4, -0.39 + seed(i) * 0.65, 0.014, 0.01, '#0d311e7d');
  c.restore();
  oval(c, 0.254, -0.19, 0.067, 0.069, '#c4b766');
  oval(c, 0.259, -0.19, 0.046, 0.048, '#0a1412');
  oval(c, 0.28, -0.204, 0.016, 0.016, `rgba(237,255,235,${0.51 + 0.47 * bass})`);
  c.fillStyle = shade(c, -0.16, 0.72, '#031f2900', '#09282f40', '#092b30f2');
  c.fillRect(-2, -2, 4, 4);
  c.restore();
}

function shoals(c: Brush, w: number, h: number, unit: number, t: number, lights: DiveLight) {
  // Two loose shoals hold station above and below the diver. Offset
  // the drift of each depth layer so neighbors can overtake one another.
  for (const striped of [false, true]) {
    const dir = striped ? -1 : 1;
    const cx = w * (striped ? 0.651 : 0.563) + unit * 0.146 * Math.sin(t * 0.109 + dir);
    const span = Math.min(w * 0.32, unit * 0.69);
    for (let i = 0; i < 16; i++) {
      const k = i + (striped ? 17 : 52);
      const depth = seed(k + 28);
      const u = 2 * ((i * 0.61803399) % 1) - 0.93;
      const v = (seed(k + 4) - 0.5) * Math.sqrt(1 - 0.72 * u * u);
      const phase = seed(k) * tau + t * (2.1 + 0.6 * seed(k + 57));
      const drift = 0.29 * t + 0.7 * k;
      const x = cx + span * u + unit * 0.036 * Math.cos(drift);
      const arc = (striped ? 0.183 : 0.43) * h + unit * 0.043 * Math.sin(4 * u + t * 0.213);
      const y = arc + unit * (0.164 * v + 0.018 * Math.sin(drift));
      const size = unit * (0.041 + 0.028 * depth) * (striped ? 1 : 1.18);
      flank(c, x, y, size, dir, 0.13 * Math.cos(0.58 * t + u * 3 + k));
      c.globalAlpha = 0.48 + 0.45 * depth;
      if (striped) sergeant(c, phase, lights);
      else goatfish(c, phase, lights);
      c.restore();
    }
  }
}

// Project a soft pool onto the sand, letting it spread as the fish rises.
function sandShadow(c: Brush, x: number, y: number, size: number, clearance: number) {
  c.save();
  c.translate(x - clearance * 0.29, y);
  c.scale(size * 0.55 + clearance * 0.42, size * 0.068 + clearance * 0.14);
  const shadow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, `rgba(5,59,88,${0.5 / (1 + (clearance / size) ** 2)})`);
  shadow.addColorStop(1, '#053b5800');
  c.fillStyle = shadow;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

export function aruba(c: Brush, w: number, h: number, t: number, lights: DiveLight) {
  const unit = Math.min(h, w * 0.78);
  moray(c, w, h, t, lights);
  diver(
    c,
    t,
    w * 0.615 + unit * 0.064 * Math.cos(t * 0.117),
    h * 0.316 + unit * 0.038 * Math.sin(t * 0.21),
    unit * 0.232,
    lights,
  );
  shoals(c, w, h, unit, t, lights);
  const { height } = wreckSize(w, h);
  const floor = h - height * 0.091;
  const trunkSize = unit * 0.21, angelSize = unit * 0.353;
  const trunkX = 0.751 * w + unit * (0.078 * Math.cos(t * 0.18) + 0.026 * Math.sin(t * 0.47));
  const trunkY = 0.721 * h + 0.046 * unit * Math.sin(t * 0.33);
  const angelX = 0.346 * w + unit * (0.092 * Math.sin(t * 0.15) + 0.025 * Math.cos(t * 0.378));
  const angelY = 0.632 * h + 0.053 * unit * Math.sin(t * 0.2538);
  sandShadow(c, trunkX, floor, trunkSize, floor - trunkY);
  sandShadow(c, angelX, floor + 0.023 * unit, angelSize, floor - angelY);
  garden(c, w, h, height, t, lights);
  // A loose string of blue tangs passes behind the two grazing fish.
  const path = w + 0.34 * unit;
  for (let i = 0; i < 6; i++) {
    const offset = Math.floor(i / 3) * 0.5 + (i % 3) * 0.087 + 0.045 * seed(i + 24) + 0.12;
    // Follow the tangent of the glide. The wrap happens fully off screen.
    const stroke = 0.62 * t + i;
    const x = path * ((offset + ((0.073 * t + 0.026 * Math.sin(stroke)) * unit) / path) % 1) - 0.17 * unit;
    const current = (3 * x) / unit - 0.227 * t;
    const bob = i * 4 + 0.34 * t;
    const y = h * 0.545 + unit * (0.063 * Math.sin(current) + 0.082 * Math.sin(bob));
    const dx = 0.073 + 0.026 * 0.62 * Math.cos(stroke);
    const dy = 0.063 * (3 * dx - 0.227) * Math.cos(current) + 0.082 * 0.34 * Math.cos(bob);
    flank(c, x, y, unit * (0.1 + 0.077 * seed(i + 7)), 1, 0.61 * Math.atan2(dy, dx));
    c.globalAlpha = 0.8 + 0.18 * seed(i + 33);
    blueTang(c, t * 2.54 + i, lights);
    c.restore();
  }
  flank(c, trunkX, trunkY, trunkSize, -1, 0.09 + 0.14 * Math.cos(t * 0.39));
  trunkfish(c, t * 2.17, lights);
  c.restore();
  flank(c, angelX, angelY, angelSize, 1, 0.048 + 0.094 * Math.sin(t * 0.287));
  frenchAngel(c, t * 1.83, lights);
  c.restore();
}
