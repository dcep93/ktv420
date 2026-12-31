import { seed } from '../stemScene';
import { pool } from '../stageLight';
import { theatre } from '../theatre';
import { proscenium } from '../sceneImage';
import { tau } from './score';
import type { SkinId } from './skins';

type Brush = CanvasRenderingContext2D;
export const floor = 788;
export function layout(w: number, skin: SkinId) {
  const water = skin === 'echo' || skin === 'nova';
  const span = skin === 'blaze' ? Math.max(.58 * w, w - 790) : w * (water ? .87 : .81);
  return { water, span, mid: w / 2, unit: Math.min(1000, w / 1.36) };
}

function line(c: Brush, x: number, y: number, x2: number, y2: number, tint: string, width: number) {
  c.strokeStyle = tint;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
}

function arena(c: Brush, w: number) {
  const m = w / 2;
  // Cable roof, catwalk and three rings of seats seen from the floor.
  for (let i = -22; i <= 22; i++) {
    line(c, m + w * i / 50, 202, m + w * i / 12, -50, '#18182b', 3);
  }
  for (let i = 0; i < 5; i++) {
    c.strokeStyle = i % 2 ? '#090913' : '#232134';
    c.lineWidth = i % 2 ? 13 : 3;
    c.beginPath();
    c.ellipse(m, -105, w * (.3 + i * .11), 160 + i * 23, 0, 0, Math.PI);
    c.stroke();
  }
  for (const side of [-1, 1]) {
    c.save();
    c.translate(m, 0);
    c.scale(side, 1);
    for (let tier = 0; tier < 3; tier++) {
      const y = 427 + tier * 133;
      for (let i = 0; i < 430; i++) {
        const u = seed(i + tier * 990);
        const x = w * (.27 + u * .24);
        const top = y - 131 * u * u;
        c.fillStyle = i % 41 === 0 ? '#f8d6ad99' : i % 6 ? '#252238' : '#544368';
        c.fillRect(x, top - seed(i + 451) * 79, i % 41 ? 2 : 4, 2);
      }
      for (let i = 0; i < 36; i++) {
        const u = i / 36, x = w * (.27 + u * .24), top = y - 131 * u * u;
        line(c, x, top, x + w / 150, top - u * 7.4, '#211d35', 14);
        line(c, x, top - 6, x + w / 150, top - u * 7.4 - 6, '#876047', 2);
        if (i % 5 === 0) {
          c.fillStyle = '#ffc483';
          c.fillRect(x, top + 18, 6, 2);
        }
      }
    }
    c.restore();
  }
  const back = c.createLinearGradient(0, 0, w, 0);
  back.addColorStop(0, '#02041250');
  back.addColorStop(.11, '#06051566');
  back.addColorStop(.25, '#050511');
  back.addColorStop(.75, '#050511');
  back.addColorStop(.89, '#06051566');
  back.addColorStop(1, '#02041250');
  c.fillStyle = back;
  c.fillRect(0, 200, w, floor - 200);
  pool(c, m, floor, w * .45, 590, '#343363', .28);
  // Two flown line arrays frame the opening in front of the seating bowl.
  for (const side of [-1, 1]) {
    const x = m + side * w * .392;
    line(c, x, 0, x, 291, '#141326', 3);
    for (let j = 0; j < 10; j++) {
      const inset = Math.max(0, j - 5) ** 2;
      const left = x - side * inset - w * .012;
      c.fillStyle = '#04040c';
      c.fillRect(left, 283 + j * 19, w * .024, 19);
      c.fillStyle = '#222135';
      c.fillRect(left, 283 + j * 19, w * .024, 1.8);
    }
  }
}

function skyline(c: Brush, w: number, skin: SkinId) {
  const m = w / 2;
  for (let i = 0; i < 480; i++) {
    const r = i % 24 ? 1.1 : 2;
    c.fillStyle = i % 5 ? '#9891da52' : '#eee8ff9e';
    c.fillRect(seed(i) * w, seed(i + 77) * 640, r, r);
  }
  if (skin === 'midnight') {
    const r = Math.min(96, w * .115);
    pool(c, m, 415, r * 3, r * 3, '#7671ff', .39);
    c.fillStyle = '#b5bef3';
    c.beginPath();
    c.arc(m, 415, r, 0, tau);
    c.fill();
    for (let i = 0; i < 68; i++) {
      const d = seed(i) * .82 * r;
      c.fillStyle = '#49449124';
      c.beginPath();
      c.arc(m + Math.sin(i) * d, 415 + Math.cos(i) * d, seed(i + 24) * r * .14, 0, tau);
      c.fill();
    }
  }
  for (let j = 0; j < 3; j++) {
    c.fillStyle = ['#282448', '#16162f', '#090d1c'][j];
    c.beginPath();
    c.moveTo(0, floor);
    for (let i = 0; i <= 300; i++) {
      const u = i / 300, edge = Math.abs(2 * u - 1);
      const ridge = Math.abs(Math.sin(u * 10 + j)) * 115 + Math.sin(u * 39 + j) * 29 + seed(i) * 14;
      c.lineTo(u * w, 711 + j * 39 - (ridge + edge * 215) * (skin === 'echo' ? .28 : .86));
    }
    c.lineTo(w, floor);
    c.fill();
  }
  if (skin === 'echo') {
    // A distant pier and a stationary observation wheel.
    const x = .82 * w, y = 540, r = Math.min(.145 * w, 188);
    line(c, x - .48 * r, floor, x, y, '#48405d', 9);
    line(c, x + .48 * r, floor, x, y, '#48405d', 9);
    for (let i = 0; i < 32; i++) {
      const a = i * tau / 32;
      const dx = r * Math.cos(a), dy = r * Math.sin(a);
      line(c, x, y, x + dx, y + dy, '#473354', 1.6);
      line(c, x + dx, y + dy, x + r * Math.cos(a + tau / 32), y + r * Math.sin(a + tau / 32), '#bf6b87', 3);
      c.fillStyle = '#ffb674';
      c.fillRect(x + dx - 3, y + dy, 6, 5);
    }
    for (let i = 0; i < 200; i++) {
      const h = 16 + seed(i) * 48;
      c.fillStyle = '#100e20';
      c.fillRect(i * w / 200, floor - h, w / 190, h);
      c.fillStyle = '#ffa15c';
      c.fillRect(i * w / 200, floor - h, 2, 2);
    }
  } else if (skin === 'midnight') {
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = m + side * w * (.21 + i * .095), top = 500 - i * 123, b = w * .046;
      c.fillStyle = '#080716';
      c.fillRect(x - b * .23, top, b * .46, floor - top);
      c.beginPath();
      c.moveTo(x - b * .32, top);
      c.lineTo(x, top - 112);
      c.lineTo(x + b * .32, top);
      c.fill();
      c.strokeStyle = '#0a091a';
      c.lineWidth = b * .34;
      c.beginPath();
      c.moveTo(x, top + 150);
      c.quadraticCurveTo(x, top, x + side * b, top - 12);
      c.quadraticCurveTo(x + side * b * 2, top, x + side * b * 2, top + 150);
      c.stroke();
    }
  } else {
    for (let i = 0; i < 124; i++) {
      const u = seed(i + 222), x = u * w;
      const h = (35 + seed(i) * 80 + Math.abs(2 * u - 1) ** 3 * 300) * (skin === 'nova' ? .48 : 1.7);
      c.fillStyle = i % 2 ? '#060915' : '#080c19';
      for (let k = 0; k < 6; k++) {
        const y = floor - h + h * .12 * k, b = h * (.058 + k * .018);
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x + b, y + h * .4);
        c.lineTo(x - b, y + h * .4);
        c.fill();
      }
    }
    if (skin === 'vesper') for (let i = 0; i < 76; i++) {
      const x = seed(i + 310) * w, y = 660 - Math.abs(x / w - .5) ** 2 * 1800 + seed(i) * 110;
      pool(c, x, y, 26, 34, '#ff693a', .46);
      c.fillStyle = '#ffb45d';
      c.fillRect(x - 2, y - 4, 4, 8);
    }
  }
}

// No clock, cue or stem values enter the scenery pass.
export function stage(c: Brush, w: number, skin: SkinId) {
  const { water, mid, span } = layout(w, skin);
  const sky = c.createLinearGradient(0, 0, 0, floor);
  sky.addColorStop(0, '#02030a');
  sky.addColorStop(.58, skin === 'nova' ? '#11304c' : '#100d24');
  sky.addColorStop(1, skin === 'echo' ? '#702c54' : skin === 'vesper' ? '#58213c' : '#262246');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, 1000);
  if (skin === 'ny26') arena(c, w);
  else if (skin !== 'blaze') skyline(c, w, skin);
  const deck = c.createLinearGradient(0, floor, 0, 1000);
  deck.addColorStop(0, water ? '#1d1b38' : '#262036');
  deck.addColorStop(.55, '#090817');
  deck.addColorStop(1, '#02030a');
  c.fillStyle = deck;
  c.fillRect(0, floor, w, 1000 - floor);
  if (water) {
    for (let i = 0; i < 1350; i++) {
      c.fillStyle = i % 2 ? '#65518233' : '#00021b66';
      c.fillRect(seed(i) * w, floor + seed(2 * i) * 210, seed(i + 37) * 45, 2);
    }
  } else {
    for (let i = -24; i <= 24; i++) line(c, mid + w * i / 44, floor, mid + w * i / 32, 889, '#08081188', 2);
    c.fillStyle = '#07070e';
    c.fillRect(0, 883, w, 117);
    for (let i = -9; i <= 9; i++) {
      const x = mid + i * span / 20;
      c.fillStyle = '#12101e';
      c.fillRect(x - span * .022, 886, span * .044, 33);
    }
    if (skin === 'blaze') {
      theatre(c, w, 1000);
      c.fillStyle = '#05031663';
      c.fillRect(0, 0, w, 1000);
    }
    // The stationary silhouettes put the lip of the stage above eye level.
    for (let row = 0; row < 3; row++) for (let i = 0; i < 130; i++) {
      const x = w * (i + seed(i + row)) / 129, y = 931 + row * 37 - seed(i + row * 122) * 39;
      const r = 10 + row * 7 + 7 * seed(i);
      c.fillStyle = ['#0e0d1d', '#070713', '#020208'][row];
      c.beginPath();
      c.ellipse(x, y, r, r * 1.23, 0, 0, tau);
      c.moveTo(x + r * 2.4, y + r * 2.45);
      c.ellipse(x, y + r * 2.45, r * 2.4, r * 1.6, 0, 0, tau);
      c.fill();
      if (i % 13 === 0) {
        c.fillStyle = '#98a8cc95';
        c.fillRect(x, y - 27, 9, 5);
      }
    }
  }
}

const scenery = new WeakMap<HTMLCanvasElement, { image: HTMLCanvasElement; skin: SkinId; ready: boolean }>();
export function backdrop(canvas: HTMLCanvasElement, c: Brush, w: number, skin: SkinId) {
  if (typeof document === 'undefined') return stage(c, w, skin);
  const ready = skin !== 'blaze' || proscenium.prepare();
  let cached = scenery.get(canvas);
  if (!cached || cached.skin !== skin || cached.ready !== ready ||
      cached.image.width !== canvas.width || cached.image.height !== canvas.height) {
    const image = cached?.image ?? document.createElement('canvas');
    image.width = canvas.width;
    image.height = canvas.height;
    const layer = image.getContext('2d');
    if (!layer) return stage(c, w, skin);
    layer.scale(canvas.height / 1000, canvas.height / 1000);
    stage(layer, w, skin);
    cached = { image, skin, ready };
    scenery.set(canvas, cached);
  }
  c.drawImage(cached.image, 0, 0, w, 1000);
}
