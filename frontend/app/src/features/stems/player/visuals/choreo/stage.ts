import { circuit, grid } from './nightStages';
import { arena } from './arena';
import { midnight } from './midnight';
import type { SkinId } from './skins';
import { seed } from '../stemScene';
import { clamp, mix, radians, tau, type Cue, type Levels, type Figure } from './score';

const { sin, cos, PI } = Math;
type Context = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;
type Palette = { zenith: string; sky: string; haze: string; ridge: string; ink: string; sun: string; glow: string };
const palettes: Record<Figure['light'], Palette> = {
  jade:    { zenith: '#052336', sky: '#10616c', haze: '#90d4bf', ridge: '#246175', ink: '#061c31', sun: '#ff6651', glow: '#ffdaa0' },
  dawn:    { zenith: '#703852', sky: '#e46854', haze: '#ffca86', ridge: '#924058', ink: '#341d3c', sun: '#fff1c1', glow: '#ffcd70' },
  indigo:  { zenith: '#0c0b2c', sky: '#252356', haze: '#8073a4', ridge: '#352857', ink: '#0c0b26', sun: '#f3957d', glow: '#ffe497' },
  ember:   { zenith: '#3c1027', sky: '#ae2531', haze: '#ff834d', ridge: '#851b36', ink: '#260e24', sun: '#ffce79', glow: '#ffeaa8' },
  lacquer: { zenith: '#160e22', sky: '#660d29', haze: '#d72b2c', ridge: '#660a28', ink: '#200d1d', sun: '#ff522e', glow: '#ffcf79' },
  ice:     { zenith: '#0c1931', sky: '#16406a', haze: '#6cabbc', ridge: '#264260', ink: '#07142c', sun: '#e0f5ec', glow: '#a2f7ff' },
  plum:    { zenith: '#270d36', sky: '#7b2051', haze: '#ff8891', ridge: '#6c1c56', ink: '#250f32', sun: '#ff9653', glow: '#ffd993' },
  gold:    { zenith: '#6d2323', sky: '#d46831', haze: '#ffdf8d', ridge: '#964131', ink: '#391529', sun: '#fff5c8', glow: '#fff7ad' },
};

function fill(ctx: Context, color: Paint, opacity = 1) {
  ctx.globalAlpha = opacity;
  ctx.fillStyle = color;
  ctx.fill();
}
function stroke(ctx: Context, color: string, opacity: number, width = 1.5) {
  ctx.globalAlpha = opacity;
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}
function oval(ctx: Context, x: number, y: number, rx: number, ry = rx) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
}
function wash(ctx: Context, x: number, y: number, radius: number, color: string, alpha: number) {
  const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
  halo.addColorStop(0, color);
  halo.addColorStop(1, color + '00');
  ctx.fillStyle = halo;
  ctx.globalAlpha = alpha;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function moon(ctx: Context, p: Palette, x: number, y: number, r: number, cue: Cue, levels: Levels) {
  const eclipse = cue.figure.set === 'eclipse';
  const bass = levels.bass, radius = r * (1 + bass * .065);
  wash(ctx, x, y, r * 2.3, p.sun, .24 + .3 * bass);
  for (const k of [1.05, 1.1, 1.36]) {
    oval(ctx, x, y, radius * (k + bass * (k - 1) * .41));
    stroke(ctx, p.glow, .28 + bass * .46, k === 1.05 ? 3 : 1);
  }
  const sun = ctx.createLinearGradient(x, y - radius, x, y + radius);
  sun.addColorStop(0, p.sun); sun.addColorStop(.75, p.sun); sun.addColorStop(1, p.haze);
  oval(ctx, x, y, radius);
  fill(ctx, sun);
  if (eclipse) {
    oval(ctx, x + r * .09 * sin(cue.time * .37), y + r * .06, r * .982);
    fill(ctx, p.ink);
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(i * PI / 4 + cue.time * .12);
      oval(ctx, 0, 0, radius * 1.73, radius * 1.13);
      stroke(ctx, p.glow, .48);
      const a = cue.time * .64 + i * 1.6;
      oval(ctx, cos(a) * radius * 1.73, sin(a) * radius * 1.13, 4 + 5 * levels.drums);
      fill(ctx, p.glow);
      ctx.restore();
    }
  }
}

// Silhouettes are layers of moving scenery, like flats on a stage.
function mountains(ctx: Context, w: number, floor: number, p: Palette, pan: number) {
  for (let layer = 0; layer < 4; layer++) {
    const step = 112 + 32 * layer;
    const shift = pan * (layer + 1) * .19;
    ctx.beginPath();
    ctx.moveTo(-1, floor + 1);
    for (let i = Math.floor(-shift / step) - 1; i * step + shift < w + step; i++) {
      const x = i * step + shift;
      const y = floor - (4 - layer) * (14 + 55 * seed(i + 71 * layer) + 21 * cos(i * .74 + layer));
      ctx.lineTo(x, y);
      ctx.lineTo(x + step * .16, y + 6);
    }
    ctx.lineTo(w + 1, floor + 1);
    fill(ctx, layer < 2 ? p.ridge : p.ink, [.31, .52, .45, .74][layer]);
  }
}

function grove(ctx: Context, w: number, floor: number, p: Palette, pan: number, storm: boolean) {
  for (let layer = 0; layer < 3; layer++) {
    const step = [42, 89, 191][layer] * Math.max(1, w / 3400), shift = pan * (layer + 1) * .6;
    ctx.beginPath();
    for (let i = Math.floor(-shift / step) - 2; i * step + shift < w + step; i++) {
      const x = (i + .3 * seed(i)) * step + shift;
      const edge = clamp(Math.abs(x - w * .5) / Math.min(w * .48, 875));
      const height = (120 + (storm ? 490 : 820) * edge ** 1.8) * (.7 + seed(i + 15 * layer) * .6) * (.6 + layer * .31);
      const base = floor + 1;
      const top = base - height;
      ctx.moveTo(x, top);
      for (const side of [1, -1]) {
        for (let b = 0; b < 8; b++) {
          const j = side > 0 ? b : 7 - b;
          const span = height * (.064 + j * .017) * (.72 + seed(i * 20 + j) * .48);
          const y = top + height * (.21 + j * .11);
          if (side > 0) ctx.lineTo(x + span * .41, y - height * .15);
          ctx.lineTo(x + side * span, Math.min(base, y));
          if (side < 0) ctx.lineTo(x - span * .41, y - height * .15);
        }
        if (side > 0) ctx.lineTo(x, base);
      }
      ctx.closePath();
    }
    fill(ctx, layer === 0 ? p.ridge : p.ink, [.44, .71, .98][layer]);
  }
}

function water(ctx: Context, w: number, floor: number, x: number, p: Palette, t: number, levels: Levels) {
  const depth = 1000 - floor;
  const gradient = ctx.createLinearGradient(0, floor, 0, 1000);
  gradient.addColorStop(0, p.ridge); gradient.addColorStop(1, p.ink);
  ctx.fillStyle = gradient;
  ctx.globalAlpha = 1;
  ctx.fillRect(0, floor, w, depth);
  ctx.globalAlpha = .5;
  ctx.fillStyle = p.glow;
  ctx.fillRect(0, floor, w, 2);
  for (let i = 0; i < 100; i++) {
    const k = seed(i + 1) ** 2, y = floor + k * depth;
    const px = x + (seed(i + 200) - .5) * (190 + k * 310) + sin(t * 2 + i) * 17;
    const width = (1 - k * .7) * (7 + 87 * seed(i + 3)) * (1 + levels.bass * .6);
    ctx.globalAlpha = (.18 + .45 * seed(i + 82)) * (1 - k);
    ctx.fillRect(px - width / 2, y, width, 1 + k * 4);
  }
  for (let i = 0; i < 6; i++) {
    const u = ((t * .49 + i) % 6) / 6;
    oval(ctx, w * .5, floor + depth * .46, 13 + u * 810, 2 + u * 102);
    stroke(ctx, p.glow, (.19 + levels.drums * .76) * (1 - u), 1 + levels.drums * 3);
  }
}

function gallery(ctx: Context, w: number, p: Palette, t: number, floor: number, pan: number, levels: Levels) {
  const vanishing = w * .5 + .26 * pan, h = floor - 372;
  for (let i = 0; i < 8; i++) {
    const f = ((i + t * .68) % 8) / 8;
    const scale = .42 / (1.08 - f);
    const r = 615 * scale, top = h - 481 * scale;
    const bottom = h + 538 * scale;
    ctx.beginPath();
    ctx.rect(vanishing - r, top, r * 2, bottom - top);
    stroke(ctx, p.ink, clamp(f * 8), 63 * scale);
    stroke(ctx, p.glow, clamp(f * 6) * .87, 5 * scale);
    const offset = 22 * scale;
    ctx.beginPath();
    ctx.rect(vanishing - r + offset, top + offset, (r - offset) * 2, bottom - top - 2 * offset);
    stroke(ctx, p.sun, clamp(f * 6), 3 * scale);
    for (const side of [-1, 1]) {
      for (let k = 0; k < 13; k++) {
        const x = vanishing + side * (r - offset * .5), y = mix(top, bottom, (k + .5) / 13);
        oval(ctx, x, y, (3 + 3 * levels.drums) * scale);
        fill(ctx, p.glow, clamp(f * 8) * (.55 + .45 * sin(t * 4 + k)));
      }
    }
  }
}

function rosette(ctx: Context, w: number, p: Palette, t: number, bloom: boolean, levels: Levels) {
  ctx.save();
  ctx.translate(w * .5, bloom ? 486 : 820);
  ctx.rotate(bloom ? t * .12 : .052 * sin(t * 1.2));
  const count = bloom ? 20 : 48;
  for (let i = 0; i < count; i++) {
    const size = bloom ? 595 + 50 * cos(t * 2 + i * PI) : 957;
    const r = size * (1 + levels.other * .12);
    const span = r * Math.tan(PI / count);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    if (bloom) {
      ctx.bezierCurveTo(span, -r * .51, span * 1.6, -r * .68, 0, -r);
      ctx.bezierCurveTo(-span * 1.6, -r * .68, -span, -r * .51, 0, 0);
    } else {
      ctx.lineTo(span, -r); ctx.lineTo(-span, -r); ctx.closePath();
    }
    fill(ctx, i % 2 ? p.ink : p.sun, i % 2 ? .4 : .17);
    stroke(ctx, p.glow, .56, 2);
    ctx.beginPath();
    ctx.moveTo(0, -r * .22); ctx.lineTo(0, -r * .91);
    stroke(ctx, p.glow, .49, 1.4);
    oval(ctx, 0, -r * .83, 7 + levels.drums * 8);
    fill(ctx, p.glow, .92);
    ctx.rotate(tau / count);
  }
  for (const r of [310, 321, 331, 421, 446, 730, 758, 880]) {
    oval(ctx, 0, 0, r);
    stroke(ctx, p.glow, .46, r === 446 ? 4 : 1.3);
  }
  ctx.restore();
}

function lanterns(ctx: Context, w: number, cue: Cue, levels: Levels, floor: number, pan: number) {
  const { time, figure: { set, light } } = cue;
  const ember = set === 'fan' || set === 'bloom';
  const tint = palettes[light];
  const p = { zenith: '#140c35', sky: ember ? '#981970' : '#52207c', haze: tint.haze, ink: '#160f38',
    ridge: '#642a71', sun: '#fff2cb', glow: '#ffb2ea' };
  const sky = ctx.createLinearGradient(0,0,0,floor);
  sky.addColorStop(0,p.zenith); sky.addColorStop(.68,p.sky); sky.addColorStop(1,p.haze);
  ctx.fillStyle = sky; ctx.fillRect(0,0,w,1000);
  const x = w * .5 + Math.min(w * .19, 329) + .35 * pan;
  moon(ctx,p,x,247,Math.min(112,w * .17),cue,levels);
  mountains(ctx,w,floor,p,pan);
  grove(ctx,w,floor,p,pan,set === 'storm');
  water(ctx,w,floor,x,p,time,levels);
  const gap = Math.max(157,w / 21), offset = pan * .27;
  // A garland curving over the camera, with floating lights beyond it.
  for (let layer = 0; layer < 2; layer++) {
    const hanging = layer === 1;
    const at = (u: number) => 58 + 54 * cos((u - offset) / gap * .64 + time * .18);
    if (hanging) {
      ctx.beginPath();
      for (let u = 0; u < w + 33; u += 32) ctx.lineTo(u,at(u));
      stroke(ctx,'#140d2c',1,5);
    }
    for (let i = -2; i * gap < w + gap; i++) {
      const u = gap * (i + .5) + offset;
      const y = hanging ? at(u) : floor - (seed(i + 42) * 930 + time * (26 + 30 * seed(i))) % 930;
      const r = (hanging ? 29 : 14) * (1 + .21 * levels.bass);
      ctx.save(); ctx.translate(u,y); ctx.rotate(.148 * sin(i + time * 1.4));
      const color = i % 2 ? '#ff4790' : '#ff9a55';
      wash(ctx,0,r,r * 3.5,color,.32 + .47 * levels.drums);
      oval(ctx,0,1.25 * r,r,r * 1.22); fill(ctx,color);
      oval(ctx,0,1.25 * r,.58 * r,r * 1.04); fill(ctx,'#fff1af',.69 + .3 * levels.vocals);
      ctx.fillStyle = '#25133c'; ctx.globalAlpha = 1;
      for (const k of [0,2.3]) ctx.fillRect(-r * .43,k * r,r * .86,r * .21);
      ctx.fillStyle = '#ffc6aa'; ctx.fillRect(-2,r * 2.51,4,r * .87);
      ctx.restore();
    }
  }
}

function mountainLake(ctx: Context, w: number, cue: Cue, levels: Levels, floor: number, pan: number) {
  const { figure: { set, light }, time } = cue;
  const p = palettes[light];
  const formal = set === 'gallery' || set === 'bloom' || set === 'fan' || set === 'eclipse';
  const x = w * .5 + (formal ? 0 : clamp(w / 1000) * (pan * .78 - 146));
  const y = formal ? 461 : floor - 366 + 36 * sin(time * .3);
  const r = Math.min(w * .29, set === 'eclipse' ? 265 : formal ? 199 : 154);
  const sky = ctx.createLinearGradient(0, 0, 0, floor);
  sky.addColorStop(0, p.zenith); sky.addColorStop(.6, p.sky); sky.addColorStop(1, p.haze);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, 1000);
  if (set === 'fan' || set === 'bloom') rosette(ctx, w, p, time, set === 'bloom', levels);
  moon(ctx, p, x, y, r, cue, levels);
  if (!formal) {
    mountains(ctx, w, floor, p, pan);
    if (set !== 'lake') grove(ctx, w, floor, p, pan, set === 'storm');
  }
  water(ctx, w, floor, x, p, time, levels);
  if (set === 'gallery') gallery(ctx, w, p, time, floor, pan, levels);
  ctx.globalAlpha = 1;
}

// Register every costume's stage here. The song supplies the same cues to each.
const backgrounds: Record<SkinId, typeof mountainLake> = {
  nova: mountainLake, vesper: lanterns, blaze: circuit, echo: grid, midnight, ny26: arena,
};

export function stage(ctx: Context, w: number, cue: Cue, levels: Levels, skin: SkinId) {
  const pan = 290 * sin(cue.camera[0] * radians) + 61 * sin(cue.time * .33);
  const floor = 680 - cue.camera[1] * 3.2 - 126 * clamp((930 - w) / 500);
  backgrounds[skin](ctx, w, cue, levels, floor, pan);
}

export function atmosphere(ctx: Context, w: number, cue: Cue, levels: Levels, skin: SkinId) {
  const { figure: { set, light }, time } = cue, p = palettes[light];
  const glow = skin === 'vesper' ? '#ffaddb' : skin === 'echo' ? '#91fff1' : p.glow;
  const court = skin === 'ny26';
  const storm = set === 'storm' && !court, count = Math.min(440, Math.ceil(w * (storm ? .22 : .09)));
  const t = time * (storm ? 4 : 1);
  for (let i = 0; i < count; i++) {
    const depth = seed(i + 125);
    const x = ((seed(i) * w + t * (21 + 82 * depth)) % (w + 80)) - 40;
    const y = (seed(i + 17) * 1100 + t * (19 + 53 * depth)) % 1100 - 50;
    const size = (1 + 5 * depth ** 3) * (1 + levels.other * 1.3);
    const glint = .5 + .5 * sin(t * 2 + i * 31);
    if (court) {
      ctx.fillStyle = ['#f58426', '#4d9dff', '#fff8ea'][i % 3];
      ctx.globalAlpha = (.3 + .7 * glint) * (set === 'fan' || set === 'bloom' ? 1 : .45);
      ctx.fillRect(x, y, size * 2, size * Math.cos(i + time * 4));
    } else if (skin === 'blaze' || skin === 'echo') {
      ctx.fillStyle = skin === 'blaze' ? '#ffdc98' : '#a5fc77';
      ctx.globalAlpha = glint * (.12 + .5 * levels.drums);
      ctx.fillRect(x, y, skin === 'blaze' ? size * 10 : size, size * .65);
    } else if (storm) {
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - size * 5, y - size * 4);
      stroke(ctx, glow, .13 + glint * .37, 1.6);
    } else if (i % 5 === 0) {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(i + t * 1.41);
      ctx.beginPath();
      ctx.moveTo(-size * 1.7, 0); ctx.lineTo(0, -size * .73); ctx.lineTo(size * 1.8, 0); ctx.lineTo(0, size * .43);
      fill(ctx, i % 2 ? glow : '#ff6543', .43 + .53 * glint);
      ctx.restore();
    } else {
      ctx.fillStyle = glow;
      ctx.globalAlpha = glint * (.52 + .48 * levels.other);
      ctx.fillRect(x, y, size, size);
      if (i % 11 === 0) {
        const flare = size * glint * (1.4 + 3.4 * levels.drums);
        ctx.fillRect(x - flare, y, flare * 2, 1.3);
        ctx.fillRect(x, y - flare, 1.3, flare * 2);
      }
    }
  }
  ctx.save();
  ctx.translate(w * .5, 480);
  ctx.scale(w / 1000, 1);
  const vignette = ctx.createRadialGradient(0, 0, 287, 0, 0, 716);
  vignette.addColorStop(0, p.ink + '00'); vignette.addColorStop(1, p.ink);
  ctx.globalAlpha = .74; ctx.fillStyle = vignette;
  ctx.fillRect(-500, -480, 1000, 1000);
  ctx.restore();
}
