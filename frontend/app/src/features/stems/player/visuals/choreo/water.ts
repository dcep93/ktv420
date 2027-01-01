import { seed } from '../stemScene';
import { tau } from './score';
import { floor } from './stage';

type Brush = CanvasRenderingContext2D;
const depth = 1000 - floor;
const buffers = new WeakMap<HTMLCanvasElement, Brush>();
let texture: HTMLCanvasElement | undefined;

// Wave crests break up the reflection along the waterline as well as
// across it. The grain belongs to the surface, independent of the lamps.
function surfaceTexture() {
  if (texture) return texture;
  const tile = document.createElement('canvas');
  tile.width = 384;
  tile.height = 128;
  const ctx = tile.getContext('2d');
  if (!ctx) return;
  const mask = ctx.createImageData(tile.width, tile.height);
  for (let y = 0; y < tile.height; y++) {
    const size = 2 + Math.floor(7 * y / tile.height);
    for (let x = 0; x < tile.width; x++) {
      const at = x / size, i = Math.floor(at);
      const a = seed(y * tile.width + i), b = seed(y * tile.width + i + 1);
      const glint = a + (b - a) * (at - i);
      mask.data[(y * tile.width + x) * 4 + 3] = 39 + 255 * glint ** 1.6;
    }
  }
  ctx.putImageData(mask, 0, 0);
  texture = tile;
  return tile;
}

// Narrow, closely spaced crests near the stage. Wider, broken reflections
// in the foreground. Each strip samples the same surface for every beam.
const bands = Array.from({ length: 64 }, (_, i) => {
  const near = (i / 64) ** 1.4;
  const far = ((i + 1) / 64) ** 1.4;
  return {
    near, height: far - near, phase: seed(i + 11) * tau, speed: .6 + seed(i + 43),
    shine: .28 + .72 * seed(i + 85), scatter: seed(i + 23) - .5,
  };
});

// Compare the same band of the frame before and after lighting. The plate
// already contains reflections of the shore, so only the show is mirrored.
// Keep this on the canvas, with no pixel readback or previous-frame trails.
function capture(c: Brush, buffer: Brush) {
  const { width, height } = c.canvas;
  buffer.drawImage(c.canvas, 0, height * (floor - depth) / 1000, width, height * depth / 1000,
    0, 0, buffer.canvas.width, buffer.canvas.height);
}

export function sampleShore(c: Brush) {
  if (typeof document === 'undefined') return;
  let buffer = buffers.get(c.canvas);
  if (!buffer) {
    buffer = document.createElement('canvas').getContext('2d', { alpha: false }) ?? undefined;
    if (!buffer) return;
    buffers.set(c.canvas, buffer);
  }
  const width = Math.min(c.canvas.width, 1024);
  const height = Math.max(1, Math.min(224, Math.round(c.canvas.height * depth / 1000)));
  if (buffer.canvas.width !== width || buffer.canvas.height !== height) {
    buffer.canvas.width = width;
    buffer.canvas.height = height;
  }
  buffer.setTransform(1, 0, 0, -1, 0, height);
  buffer.globalCompositeOperation = 'copy';
  capture(c, buffer);
  return buffer;
}

export function reflectLights(c: Brush, buffer: Brush, w: number, time: number, lagoon: boolean) {
  buffer.globalCompositeOperation = 'difference';
  capture(c, buffer);
  const { width, height } = buffer.canvas;
  buffer.setTransform(1, 0, 0, 1, 0, 0);
  buffer.globalCompositeOperation = 'destination-in';
  const surface = surfaceTexture();
  if (surface) buffer.drawImage(surface, 0, 0, width, height);
  // The jetty and the snowy point come forward on opposite shores.
  const shallows = buffer.createLinearGradient(0, 0, width, 0);
  shallows.addColorStop(0, '#0000');
  shallows.addColorStop(lagoon ? .21 : .09, '#000');
  shallows.addColorStop(lagoon ? .91 : .8, '#000');
  shallows.addColorStop(1, '#0000');
  buffer.fillStyle = shallows;
  buffer.fillRect(0, 0, width, height);
  drawRipples(c, buffer.canvas, w, time, lagoon);
}

export function drawRipples(c: Brush, reflection: HTMLCanvasElement, w: number, time: number, lagoon: boolean) {
  const { width, height } = reflection;
  const roughness = lagoon ? 1 : .5;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.translate(w / 2, floor);
  const scale = Math.min(w, 2100) * roughness;
  for (const band of bands) {
    const { near, height: size, phase, speed, shine, scatter } = band;
    const angle = phase + time * speed * roughness;
    const sway = Math.sin(angle);
    const chop = Math.cos(angle * 1.37 + 31 * near);
    const shift = scale * (.001 + .022 * near) * (scatter + .52 * sway);
    const span = w + scale * near * (.04 * chop + .024 * scatter);
    // Some wave faces catch the bright surface contact farther out.
    const source = near * (shine > .94 ? .22 : .72 + roughness * (.31 * scatter + .12 * chop));
    c.globalAlpha = (.94 - .66 * near) * shine * (.85 + .15 * chop);
    c.drawImage(reflection, 0, source * height, width, Math.max(1, size * height),
      shift - span / 2, near * depth, span, size * depth * (.72 + .28 * shine));
  }
  c.restore();
}
