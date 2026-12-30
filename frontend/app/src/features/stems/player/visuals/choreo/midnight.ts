import { seed } from '../stemScene';
import { tau, type Cue, type Figure, type Levels } from './score';

type Context = CanvasRenderingContext2D;
const { sin, cos, min, abs } = Math;
const iron = '#080c20';
const twilight: Record<Figure['light'], [string, string]> = {
  jade: ['#155378', '#86f8e6'], dawn: ['#573873', '#ffa690'], indigo: ['#322c77', '#a2b8ff'],
  ember: ['#6a2354', '#ff8962'], lacquer: ['#611534', '#ff6374'], ice: ['#16467d', '#a7ebff'],
  plum: ['#572469', '#e992fb'], gold: ['#5b2a56', '#ffbd74'],
};

function glow(c: Context, x: number, y: number, w: number, h: number, color: string, alpha: number) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, color);
  g.addColorStop(1, color + '00');
  c.globalAlpha = alpha;
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

function disc(c: Context, x: number, y: number, r: number, color: string) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = color;
  c.fill();
}

// Bats bank across the moon in a loose spiral, folding the wingtips up on the return stroke.
function flock(c: Context, x: number, y: number, r: number, t: number, levels: Levels) {
  c.fillStyle = iron;
  for (let i = 0; i < 12; i++) {
    const a = t * .54 + i * .38, v = sin(t * 10 + i * 2.4);
    const size = (5 + 14 * seed(i)) * (1 + levels.other * .4) * min(1, r / 120);
    c.save();
    c.translate(x + r * (1 + cos(a) * 2 + .6 * seed(i)), y + r * (.72 * sin(a) + seed(42 + i) - .56));
    c.rotate(.28 * sin(a * 2 + i));
    c.scale(size, size);
    c.beginPath();
    for (const s of [1, -1]) {
      c.moveTo(0, .55);
      c.quadraticCurveTo(s * .16, -.05, s * .61, .25);
      c.quadraticCurveTo(s * .63, -.14, s * 1.18, -.29 - .76 * v);
      c.quadraticCurveTo(s * .45, -.67 - .45 * v, s * .12, -.16);
      c.lineTo(s * .14, -.44); c.lineTo(0, -.24); c.closePath();
    }
    c.fill();
    c.restore();
  }
}

// Broken spires and leaning headstones on the far hill.
function churchyard(c: Context, w: number, floor: number, pan: number, chapel: boolean) {
  const rise = (x: number) => floor - 99 - 28 * sin((x - pan) * .006) - 24 * cos(x * .011);
  c.fillStyle = '#171538';
  c.globalAlpha = .58;
  c.beginPath();
  c.moveTo(0, floor);
  const step = Math.max(46, w / 75);
  for (let i = -2; i <= w / step + 2; i++) {
    const x = i * step + pan * .31;
    c.lineTo(x, rise(x));
  }
  c.lineTo(w, floor);
  c.fill();
  const tower = w * .5 + min(w * .23, 410) + pan * .15;
  c.save();
  c.translate(tower, rise(tower) + 22);
  const scale = min(1, w / 970) * (chapel ? 1.36 : .86);
  c.scale(scale, scale);
  c.globalAlpha = .88;
  c.beginPath();
  c.moveTo(-142, 0); c.lineTo(-142, -88); c.lineTo(-66, -165); c.lineTo(-46, -145);
  c.lineTo(-46, -184); c.lineTo(-62, -184); c.lineTo(0, -314); c.lineTo(62, -184);
  c.lineTo(46, -184); c.lineTo(46, -91); c.lineTo(154, -50); c.lineTo(154, 0);
  c.fill();
  c.fillRect(-3, -340, 6, 40); c.fillRect(-15, -330, 30, 5);
  c.fillStyle = '#ffc380';
  for (const x of [-94, -68, -42, -14, 12]) c.fillRect(x, x < -40 ? -90 : -156, 7, 33);
  c.restore();
  c.fillStyle = '#121633';
  c.globalAlpha = .37;
  c.beginPath();
  c.moveTo(0, floor);
  for (let i = -2; i <= w / step + 2; i++) {
    const x = i * step + pan * .47;
    c.lineTo(x, rise(x) + 59 + seed(i + 14) * 24);
  }
  c.lineTo(w, floor); c.fill();
  c.globalAlpha = .84;
  for (let i = -1; i <= w / step; i++) {
    const x = (i + seed(i) * .65) * step + pan * .47;
    const y = rise(x) + seed(i + 14) * 92;
    c.save();
    c.translate(x, y); c.rotate((seed(i + 8) - .5) * .56);
    if (i % 3) {
      c.fillRect(-6, -63, 12, 84); c.fillRect(-24, -46, 48, 10);
    } else {
      c.beginPath(); c.arc(0, -32, 20, Math.PI, tau); c.lineTo(20, 26); c.lineTo(-20, 26); c.fill();
    }
    c.restore();
  }
  c.globalAlpha = 1;
}

// A tapered trunk and forked boughs, mirrored on opposite wings of the stage.
function tree(c: Context) {
  c.fillStyle = iron;
  c.beginPath();
  c.moveTo(-160, 0);
  c.bezierCurveTo(-36, -42, -74, -192, 21, -314);
  c.lineTo(4, -427); c.lineTo(64, -531); c.lineTo(42, -670);
  c.lineTo(86, -533); c.lineTo(49, -410); c.lineTo(76, -293);
  c.bezierCurveTo(4, -206, -32, -37, 104, 0);
  c.fill();
  for (const [x, y, scale] of [[35,-312,1], [35,-422,-.89], [73,-515,.7], [-6,-206,-.65]]) {
    c.save();
    c.translate(x, y); c.scale(scale, abs(scale));
    c.beginPath();
    c.moveTo(0, 12); c.lineTo(118, -105); c.lineTo(193, -109); c.lineTo(284, -182);
    c.lineTo(193, -120); c.lineTo(142, -124); c.lineTo(182, -185);
    c.lineTo(264, -217); c.lineTo(192, -200); c.lineTo(206, -274);
    c.lineTo(168, -193); c.lineTo(106, -120); c.lineTo(0, -36);
    c.fill(); c.restore();
  }
}

function gate(c: Context, pulse: number) {
  c.fillStyle = iron;
  c.fillRect(-24, -312, 48, 312);
  for (const y of [-315, -288, -51]) c.fillRect(-34, y, 68, 12);
  for (let i = 1; i <= 12; i++) {
    const x = i * 36, y = -236 + 71 * sin(i * .26);
    c.fillRect(x - 4, y, 8, -y);
    c.beginPath();
    c.moveTo(x, y - 44); c.lineTo(x - 12, y - 5); c.lineTo(x, y + 3); c.lineTo(x + 12, y - 5);
    c.fill();
  }
  c.strokeStyle = iron; c.lineWidth = 8;
  for (const y of [-224, -194, -64]) {
    c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(216, y + 138, 432, y); c.stroke();
  }
  c.fillRect(-7, -436, 14, 130);
  c.fillRect(-29, -399, 58, 73);
  c.fillRect(-37, -407, 74, 11);
  glow(c, 0, -362, 124 + 55 * pulse, 132 + 45 * pulse, '#ff701c', .75 + pulse * .21);
  c.fillStyle = '#fff1a7';
  c.fillRect(-20, -389, 16, 54); c.fillRect(4, -389, 16, 54);
}

export function midnight(ctx: Context, w: number, cue: Cue, levels: Levels, floor: number, pan: number) {
  const { time: t, figure: { set, light } } = cue;
  const [sky, mist] = twilight[light], storm = set === 'storm', eclipse = set === 'eclipse';
  const x = w * .5 - min(w * .23, 465) + pan * .23, y = 203 + 23 * sin(t * .28);
  const r = min(w * .165, eclipse ? 166 : 132) * (1 + .055 * levels.bass);
  ctx.save();
  const gradient = ctx.createLinearGradient(0, 0, 0, 1000);
  gradient.addColorStop(0, '#080823'); gradient.addColorStop(.31, sky);
  gradient.addColorStop(.53, mist); gradient.addColorStop(.76, sky); gradient.addColorStop(1, '#090c24');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, 1000);
  if (set === 'fan' || set === 'bloom') {
    ctx.fillStyle = mist;
    ctx.globalAlpha = .058 + levels.drums * .083;
    ctx.beginPath();
    for (let i = -6; i <= 6; i++) {
      const tip = w * .5 + 286 * i + 92 * sin(t * .76);
      ctx.moveTo(w * .5, floor);
      ctx.lineTo(tip - 52, 0); ctx.lineTo(tip + 52, 0);
    }
    ctx.fill(); ctx.globalAlpha = 1;
  }
  glow(ctx, x, y, r * 3.6, r * 3.6, mist, .6 + .4 * levels.bass);
  disc(ctx, x, y, r, eclipse ? '#ff7646' : '#fffade');
  if (eclipse) disc(ctx, x + r * .22 * sin(t), y - 7, r * .93, iron);
  else {
    ctx.globalAlpha = .072;
    for (let i = 1; i < 23; i++) {
      const d = r * (.18 + .54 * seed(i)), a = i * 5.41;
      disc(ctx, x + d * cos(a), y + d * sin(a), r * (.019 + .17 * seed(i + 78) ** 3), sky);
    }
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < 9; i++) {
    const drift = sin(t * (storm ? .61 : .27) + i * .7);
    glow(ctx, x + 258 * drift, y + r * (1.28 - 2 * seed(i + 42)), 240 + 105 * seed(i), 9 + 3 * i, sky, .34);
  }
  flock(ctx, x, y, r, t, levels);
  churchyard(ctx, w, floor, pan, set === 'gallery');
  const edge = min(w * .37, 622);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(w * .5 + side * edge + pan * .42, floor);
    ctx.scale(side * min(1, w / 1270), min(1, .48 + w / 2240));
    ctx.save();
    ctx.translate(185, 0); ctx.scale(-1, set === 'grove' ? 1.28 : 1);
    tree(ctx);
    ctx.restore();
    gate(ctx, levels.drums);
    ctx.restore();
  }
  // Backlit fog rolls across the railings and spills onto wet stone.
  for (let i = 0; i < 9; i++) {
    const drift = sin(t * (storm ? .67 : .24) + i * 5) * 160;
    glow(ctx, w * (i + .5) / 9 + drift, floor - 31 + sin(i * 20 + t) * 38, w / 5 + 140, 101, mist, .52);
  }
  ctx.fillStyle = iron;
  ctx.globalAlpha = .5; ctx.fillRect(0, floor, w, 1000 - floor);
  ctx.globalAlpha = .35;
  const vanishing = w / 2 + pan * .67;
  ctx.beginPath();
  for (let i = -12; i <= 12; i++) {
    const gap = i * Math.max(100, w / 20);
    ctx.moveTo(vanishing + gap * .38, floor); ctx.lineTo(vanishing + gap, 1000);
  }
  for (const k of [0, .07, .17, .32, .56, .91]) {
    const line = floor + k * (1000 - floor);
    ctx.moveTo(0, line); ctx.lineTo(w, line);
  }
  ctx.strokeStyle = iron; ctx.lineWidth = 3; ctx.stroke();
  for (const side of [-1, 1]) {
    const lamp = w * .5 + side * edge + pan * .42;
    glow(ctx, lamp, floor, 81, 442, '#ff9544', .32 + levels.drums * .22);
  }
  ctx.restore();
}
