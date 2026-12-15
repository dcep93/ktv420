import { seed, type ArtFrame } from './artSceneState';

type Brush = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
const ink = '#201239',
  cream = '#fff2b3',
  gold = '#ffbb36',
  rose = '#ff477f',
  mint = '#67f9cb';
const { sin, cos, PI } = Math;
const turn = PI * 2;

function paint(c: Brush, fill: Paint, line = 0, edge = ink) {
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.strokeStyle = edge;
    c.lineWidth = line;
    c.stroke();
  }
}

function oval(c: Brush, x: number, y: number, w: number, h: number, fill: Paint, line = 0, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, turn);
  paint(c, fill, line);
}

function fade(c: Brush, top: number, bottom: number, ...colors: string[]) {
  const gradient = c.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
  return gradient;
}

function sparkle(c: Brush, x: number, y: number, r: number, tint: string) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + 0.7 * r, y);
  c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - 0.7 * r, y);
  c.quadraticCurveTo(x, y, x, y - r);
  paint(c, tint);
}

// The shades stay on the face while the reflections glide through the lenses.
function shades(c: Brush, t: number, voice: number) {
  const glass = fade(c, -71, 36, ink, '#68268b', '#ef4e96', '#ffb647');
  c.beginPath();
  c.moveTo(-158, -28);
  c.quadraticCurveTo(0, -38, 158, -28);
  c.strokeStyle = ink;
  c.lineWidth = 13;
  c.stroke();
  for (const side of [-1, 1]) {
    const x = side * 71;
    oval(c, x, -14, 62, 62, cream, 7);
    oval(c, x, -14, 54, 54, glass, 6);
    c.save();
    c.clip();
    const drift = 16 * sin(0.54 * t);
    oval(c, x + drift, 12, 21 + 6 * voice, 21 + 6 * voice, cream);
    for (let i = 0; i < 5; i++) {
      c.fillStyle = '#ce3887';
      c.fillRect(x - 50, 3 + i * 6, 100, 1 + i * 0.5);
    }
    c.beginPath();
    c.moveTo(x - 60, -5);
    for (let i = -6; i <= 6; i++) c.lineTo(x + i * 10, 17 + 9 * sin(i + 0.42 * t) - 4 * Math.abs(i));
    c.lineTo(x + 60, 48);
    c.lineTo(x - 60, 48);
    paint(c, ink);
    sparkle(c, x - 21, -41, 13 + 7 * voice, '#fff7ed');
    sparkle(c, x - 5, -50, 5, cream);
    c.restore();
    c.beginPath();
    c.moveTo(x - 30, -86);
    c.quadraticCurveTo(x - 1, -115 - 12 * voice, x + 32, -84);
    c.quadraticCurveTo(x, -101 - 7 * voice, x - 30, -86);
    paint(c, ink);
  }
}

function sunshine(c: Brush, t: number, voice: number, song: number) {
  // Flame-shaped lobes rotate independently of the singer. Use the slower
  // phrase envelope for reach and the syllable envelope for mouth and color.
  const rays = fade(c, -322, -140, '#ff507f', '#fc5534', gold);
  c.save();
  c.rotate(t * 0.092);
  for (let i = 0; i < 20; i++) {
    c.rotate(turn / 20);
    const curl = 34 * sin(1.28 * t + (i * PI) / 5);
    const tip = 250 + 33 * (i % 2) + 18 * cos((i * PI) / 2 - t * 0.93) + 37 * song;
    c.beginPath();
    c.moveTo(-32, -147);
    c.bezierCurveTo(-57, -206, 20 + curl, -218, curl, -tip);
    c.bezierCurveTo(63 + curl, -tip + 64, 3, -194, 32, -147);
    paint(c, i % 2 ? rays : '#ff8539', 5);
    c.beginPath();
    c.moveTo(-16, -169);
    c.quadraticCurveTo(-14, -205, curl + 15, -tip + 36);
    c.quadraticCurveTo(1, -191, 10, -169);
    paint(c, i % 2 ? '#ffdf56' : cream);
    if (voice > 0.005) {
      c.globalAlpha = voice;
      oval(c, curl, -tip - 15, 7, 9, '#ff86c1');
      c.globalAlpha = 1;
    }
  }
  c.restore();
  c.rotate(0.095 * sin(0.82 * t) + 0.034 * sin(t * 1.65));
  oval(c, 0, 0, 175, 175, '#f55049', 6);
  oval(c, 0, 0, 164, 164, cream, 4);
  oval(c, 0, 0, 154, 154, fade(c, -160, 158, '#ffe575', '#ffbe34', '#ff8442'), 5);
  for (const side of [-1, 1]) {
    oval(c, side * 106, 47, 28, 16 + 6 * voice, '#ff6057', 0, -side * 0.39);
    for (let j = 0; j < 3; j++) oval(c, side * (91 + 11 * j), 47 - 4 * j + 5 * (j % 2), 3, 3, '#992c44');
  }
  shades(c, t, voice);
  c.beginPath();
  c.moveTo(-5, -6);
  c.bezierCurveTo(-9, 19, -31, 36, 3, 36);
  c.quadraticCurveTo(15, 35, 19, 27);
  c.strokeStyle = ink;
  c.lineWidth = 5;
  c.stroke();
  const opening = voice * 45;
  const lip = 59 - voice * 25;
  c.beginPath();
  c.moveTo(-lip, 64);
  c.bezierCurveTo(-lip * 0.45, 87 - opening * 0.6, lip * 0.45, 88 - opening * 0.55, lip, 61);
  c.bezierCurveTo(lip * 0.43, 96 + opening, -lip * 0.52, 97 + opening, -lip, 64);
  paint(c, ink, 5);
  c.save();
  c.clip();
  oval(c, 3, 97 + opening * 0.68, 30, 10 + voice * 8, rose);
  c.restore();
  for (const s of [-1, 1]) oval(c, s * lip, 63, 4, 10, ink, 0, -s * 0.61);
}

// Parallel ribbons follow one curling path, from over the frame edge
// to the pinwheel at its tip. Taper the bands as the coil tightens.
function ribbon(c: Brush, edge: number, t: number, band: number) {
  const colors = [ink, '#f04280', '#ff8041', '#ffdd5a', '#a6eb68', '#30d1bb', '#2781cf', ink];
  const x = Math.min(edge * 0.59, 635) + 22 * sin(0.39 * t),
    y = 245 + 39 * sin(0.52 * t);
  const r = 178 + 29 * band;
  const width = 10 + 8 * band;
  // Match the tangent of the long sweep to a logarithmic spiral. Each
  // shared boundary is drawn both ways to keep the ink continuous.
  const gap = edge + 30 - x;
  const sweep = 150 + 91 * cos(0.53 * t) + 80 * band;
  const k = 0.17 + 0.028 * sin(0.65 * t);
  const tail = (radius: number, reverse: boolean) => {
    const shift = radius - r;
    const start = 85 + 54 * sin(0.72 * t) + shift * 1.35;
    const bend = gap * 0.47;
    if (!reverse) {
      c.moveTo(edge + 30, start);
      c.bezierCurveTo(x + gap * 0.55, start - sweep, x + bend, y + radius + k * bend, x, y + radius);
    } else c.bezierCurveTo(x + bend, y + radius + k * bend, x + gap * 0.55, start - sweep, edge + 30, start);
  };
  const coil = (radius: number, reverse: boolean) => {
    const steps = 12,
      da = ((reverse ? -1 : 1) * PI) / 3;
    let a = reverse ? turn * 2 : 0;
    for (let n = 0; n <= steps; n++) {
      const len = radius * Math.exp(-a * k);
      const dx = -len * sin(a),
        dy = len * cos(a);
      const fromX = x + dx,
        fromY = y + dy;
      if (!n && reverse) c.lineTo(fromX, fromY);
      if (n === steps) break;
      a += da;
      const next = radius * Math.exp(-a * k);
      const nx = -next * sin(a),
        ny = next * cos(a);
      c.bezierCurveTo(
        fromX - (da * (dy + k * dx)) / 3,
        fromY + (da * (dx - k * dy)) / 3,
        x + nx + (da * (ny + k * nx)) / 3,
        y + ny - (da * (nx - k * ny)) / 3,
        x + nx,
        y + ny,
      );
    }
  };
  for (let i = 0; i < colors.length; i++) {
    const a = r + (i - 4) * width,
      b = a + width;
    c.beginPath();
    tail(a, false);
    coil(a, false);
    coil(b, true);
    tail(b, true);
    paint(c, colors[i], 1.7, colors[i]);
  }
  if (band > 0.005) {
    c.globalAlpha = band;
    for (let i = 0; i < 3; i++) {
      const a = t * 0.69 + (turn * i) / 3;
      sparkle(c, x + 33 * cos(a), y + 33 * sin(a), 6 + 4 * band, cream);
    }
    c.globalAlpha = 1;
  }
  sparkle(c, x, y, 14 + 10 * band, cream);
}

function sky(c: Brush, edge: number, t: number, other: number, drums: number) {
  const hue = 252 + 37 * sin(t * 0.084);
  c.fillStyle = fade(c, 0, 730, `hsl(${hue} 58% 14%)`, `hsl(${hue + 14} 57% 31%)`, '#b53587', '#ff8d5d');
  c.fillRect(-edge, 0, 2 * edge, 1000);
  c.save();
  c.globalAlpha = 0.12 + 0.32 * other;
  for (let i = 0; i < 28; i++) {
    const a = (i * turn) / 28 + 0.03 * t;
    c.beginPath();
    c.moveTo(0, 428);
    c.lineTo((edge + 940) * cos(a), 428 + (edge + 940) * sin(a));
    c.lineTo((edge + 940) * cos(a + 0.069), 428 + (edge + 940) * sin(a + 0.069));
    paint(c, '#9956ae');
  }
  c.restore();
  for (const side of [-1, 1]) {
    c.save();
    const scale = Math.min(1, edge / 760);
    c.translate(0, 210 * (1 - scale));
    c.scale(side * scale, scale);
    ribbon(c, edge / scale, t + side * 1.7, other);
    c.restore();
  }
  const count = Math.min(210, Math.ceil(edge * 0.115));
  for (let i = 0; i < count; i++) {
    const x = (seed(i + 82) * 2 - 1) * edge;
    const y = seed(i + 27) * 647 + 10 * cos(t * 0.47 + i);
    const size = seed(i + 3);
    const sparkleSize = 2 + size * 3 + drums * (7 + size * 19);
    if (i % 3 === 0) {
      if (drums > 0.005) {
        c.globalAlpha = 0.48 * drums;
        sparkle(c, x, y, sparkleSize * 2.3, '#ff984b');
        c.globalAlpha = 1;
      }
      sparkle(c, x, y, sparkleSize * 1.5, cream);
    } else oval(c, x, y, 1.3 + size * 2, 1.3 + size * 2, i % 4 ? cream : mint);
  }
}

// Two families of curves give the checkerboard a rolling perspective.
// The same coordinates are used on both sides of every shared edge.
function valley(c: Brush, edge: number, t: number, bass: number, other: number) {
  const steps = Math.min(98, Math.ceil(edge / 18));
  const dyes = ['#351156', '#833180', '#ed4d86', '#ff9357', '#ffce51', '#5c2c80', '#2782ad', '#5de4be', ink];
  for (let layer = 0; layer < dyes.length; layer++) {
    c.beginPath();
    c.moveTo(-edge, 1000);
    for (let j = 0; j <= steps; j++) {
      const x = edge * ((2 * j) / steps - 1);
      const crest = sin(0.008 * x + t * 0.32 + layer * 0.41) + 0.38 * sin(0.014 * x - t * 0.49 + layer * 0.19);
      const y = 524 + layer * 23 + (21 + other * 13) * crest + 58 * cos(x * 0.0045 + 0.24 * t);
      c.lineTo(x, y);
    }
    c.lineTo(edge, 1000);
    paint(c, dyes[layer], 5);
  }
  const columns = Math.max(7, Math.ceil((edge + 60) / 96));
  function point(col: number, row: number) {
    const depth = (row / 8) ** 1.6;
    const x = col * (96 + 135 * depth) + 58 * sin(depth * 5 + t * 0.63);
    const y =
      677 + 436 * depth + (32 + 41 * bass) * sin(x * 0.006 + 0.75 * t + depth * 3.4) + 44 * cos(0.003 * x - 0.42 * t);
    return { x, y };
  }
  // Interpolate a curved edge through its midpoint, in either direction.
  function edgeTo(x1: number, y1: number, x2: number, y2: number) {
    const a = point(x1, y1),
      b = point(x2, y2),
      m = point((x1 + x2) / 2, (y1 + y2) / 2);
    c.quadraticCurveTo(2 * m.x - (a.x + b.x) / 2, 2 * m.y - (a.y + b.y) / 2, b.x, b.y);
  }
  c.beginPath();
  c.moveTo(-edge, 1000);
  const first = point(-columns, 0);
  c.lineTo(first.x, first.y);
  for (let col = -columns; col < columns; col++) edgeTo(col, 0, col + 1, 0);
  c.lineTo(edge, 1000);
  paint(c, ink, 4);
  c.beginPath();
  for (let row = 0; row < 8; row++)
    for (let col = -columns; col < columns; col++) {
      if ((row + col) % 2) continue;
      const start = point(col, row);
      c.moveTo(start.x, start.y);
      edgeTo(col, row, col + 1, row);
      edgeTo(col + 1, row, col + 1, row + 1);
      edgeTo(col + 1, row + 1, col, row + 1);
      edgeTo(col, row + 1, col, row);
      c.closePath();
    }
  paint(c, fade(c, 607, 1000, '#328c99', '#8447c6', '#eb5d9b'));
}

function mushroom(c: Brush, t: number, bass: number, drum: number, alt: boolean, stretch: number) {
  oval(c, 9, 3, 111, 21, '#140e38c0');
  if (bass > 0.005) {
    c.beginPath();
    c.ellipse(9, 3, 85 + 33 * bass, 15 + 8 * bass, 0, 0, turn);
    c.globalAlpha = bass * 0.8;
    c.strokeStyle = alt ? mint : rose;
    c.lineWidth = 6;
    c.stroke();
    c.globalAlpha = 1;
  }
  const swing = sin(0.97 * t);
  const capX = 48 * swing + 34 * bass;
  const capY = -254 - 49 * bass - 14 * sin(t * 1.42);
  const stem = c.createLinearGradient(-38, 0, 47, 0);
  stem.addColorStop(0, '#bd83e6');
  stem.addColorStop(0.62, cream);
  stem.addColorStop(1, '#ff9860');
  c.beginPath();
  c.moveTo(-69, 2);
  c.bezierCurveTo(-93, -41, capX + 10, -125, capX - 41, capY);
  c.lineTo(capX + 40, capY);
  c.bezierCurveTo(capX + 72, -99, 16, -92, 61, -20);
  c.bezierCurveTo(72, 19, -44, 27, -69, 2);
  paint(c, stem, 7);
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(-57 + 10 * i, -16);
    c.bezierCurveTo(-70 + 15 * i, -63, capX + 29 + 8 * i, -137, capX - 26 + 13 * i, capY);
    c.strokeStyle = '#9c518d';
    c.lineWidth = 2;
    c.stroke();
  }
  c.translate(capX, capY);
  // In portrait, only lengthen the stalks.
  c.scale(1, 1 / stretch);
  c.rotate(0.22 * swing + 0.08 * cos(0.82 * t) - 0.16);
  c.scale(1 + 0.1 * bass, 1 - 0.09 * bass);
  // Gill ribs radiate from the curved stalk to the rolled brim.
  oval(c, 0, 3, 159, 46, alt ? '#ffaa5e' : '#ff6695', 7);
  c.beginPath();
  for (let i = -14; i <= 14; i++) {
    const x = i * 10.9;
    c.moveTo(x * 0.24, 3);
    c.quadraticCurveTo(x * 0.62, 22, x, 3 + 45 * Math.sqrt(1 - (x / 160) ** 2));
  }
  c.strokeStyle = '#481648';
  c.lineWidth = 3;
  c.stroke();
  oval(c, 0, 1, 44, 16, cream, 4);
  c.beginPath();
  c.moveTo(-160, 5);
  c.bezierCurveTo(-163, -32, -112, -33, -85, -98);
  c.bezierCurveTo(-57, -172, 38, -170, 79, -104);
  c.bezierCurveTo(117, -50, 165, -42, 161, 3);
  c.bezierCurveTo(158, 39, 90, -10, 2, -8);
  c.bezierCurveTo(-82, -11, -148, 46, -160, 5);
  paint(c, fade(c, -155, 15, ...(alt ? ['#b9ff9c', '#21d8b5', '#1a6bba'] : ['#ffba45', '#fc4064', '#b4136c'])), 7);
  c.save();
  c.clip();
  for (let i = 0; i < 11; i++) {
    const x = i < 4 ? (i - 1.5) * 46 : (i - 7) * 46;
    const y = i < 4 ? -103 + 0.004 * x * x : -43 + 0.002 * x * x;
    const r = (10 + seed(i + 37) * 9) * (1 + drum * 0.22);
    oval(c, x, y, r, r * 0.8, cream, 4, x * 0.006);
    oval(c, x, y, r * 0.59, r * 0.42, alt ? '#773581' : '#fb7231', 0, x * 0.006);
    if (drum > 0.005) sparkle(c, x, y, drum * r * 1.22, '#fff6cc');
  }
  c.restore();
}

export function drawMirage({ c, w, h, state }: ArtFrame) {
  const t = state.time;
  const { music } = state;
  const { bass, drums, vocals, other } = music.levels;
  const edge = (w / h) * 500;
  c.save();
  c.translate(w / 2, 0);
  c.scale(h / 1000, h / 1000);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  sky(c, edge, t, other, drums);
  valley(c, edge, t, bass, other);
  c.save();
  const size = Math.min(1, edge / 495);
  c.translate(22 * size * sin(t * 0.38), 373 + 27 * cos(t * 0.65));
  c.scale(size, size);
  sunshine(c, t, music.vocalLight, vocals);
  c.restore();
  for (const side of [-1, 1]) {
    const scale = Math.min(1.13, edge / 620);
    const stretch = 1 + Math.max(0, 1 - edge / 650) * 1.18;
    for (const [x, y, s] of [
      [0.48, 886, 0.59],
      [0.77, 924, 1.12],
      [0.949, 992, 0.68],
    ]) {
      c.save();
      c.translate(side * (x === 0.48 ? Math.min(edge * x, 750) : edge * x), y);
      c.scale(-side * s * scale * (side < 0 ? 0.9 : 1), s * scale * stretch * (side < 0 ? 1.06 : 0.94));
      mushroom(c, t + side * 1.81 + x * 4, bass, drums, side < 0 === s > 1, stretch);
      c.restore();
    }
  }
  c.restore();
}
