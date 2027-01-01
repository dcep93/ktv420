import { seed } from './artSceneState';

type Brush = CanvasRenderingContext2D;
const cones = new Map<string, OffscreenCanvas | HTMLCanvasElement>();

// Cache just the soft spill for each gel. Paint the narrow core at
// display resolution so that a beam stays sharp as it pans across a TV.
function shaft(tint: string, fadeOut: boolean) {
  if (typeof OffscreenCanvas === 'undefined' && typeof document === 'undefined') return;
  const key = fadeOut ? tint + '/air' : tint;
  const cached = cones.get(key);
  if (cached) return cached;
  const image = typeof OffscreenCanvas === 'undefined'
    ? document.createElement('canvas') : new OffscreenCanvas(128, 256);
  image.width = 128;
  image.height = 256;
  const c = image.getContext('2d');
  if (!c) return;
  const mask = c.createImageData(image.width, image.height);
  for (let y = 0; y < image.height; y++) {
    const distance = y / image.height;
    const width = 3 + distance * 23;
    const falloff = fadeOut ? 1 - distance ** 3 : 1;
    for (let x = 0; x < image.width; x++) {
      const r = (x + 0.5 - image.width / 2) / width;
      const light = 0.57 * Math.exp(-1.95 * r * r) + 0.18 * Math.exp(-0.54 * r * r);
      mask.data[(y * image.width + x) * 4 + 3] = 255 * light * (1 - 0.76 * distance) * falloff;
    }
  }
  c.putImageData(mask, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = tint;
  c.fillRect(0, 0, image.width, image.height);
  cones.set(key, image);
  return image;
}

export function beam(
  c: Brush,
  x: number,
  y: number,
  endX: number,
  endY: number,
  spread: number,
  tint: string,
  power: number,
  fadeOut = false,
  diffusion = 0,
) {
  if (power < 0.003) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = Math.min(1, power);
  // Keep the footprint flat on the deck. Widen grazing beams a little
  // so a diagonal sweep survives in the mixer's very wide preview.
  const slope = (endX - x) / Math.max(1, Math.abs(endY - y));
  const footprint = spread * Math.min(2.2, Math.max(1, Math.hypot(1, slope) / 1.6));
  c.transform(footprint, 0, endX - x, endY - y, x, y);
  const image = shaft(tint, fadeOut);
  // Opening the frost filter spreads the soft light around the same
  // optical axis and reduces the hard center of the beam.
  const radius = 1 + 2.15 * diffusion;
  if (image) c.drawImage(image, -radius, 0, 2 * radius, 1);
  c.globalAlpha = Math.min(1, power * (image ? .58 * (1 - .86 * diffusion) : 1));
  const fill = c.createLinearGradient(0, 0, 0, 1);
  fill.addColorStop(0, tint);
  if (fadeOut) fill.addColorStop(.55, tint + '95');
  fill.addColorStop(1, tint + (fadeOut ? '00' : '54'));
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(-0.05, 0);
  c.lineTo(0.05, 0);
  c.lineTo(0.2, 1);
  c.lineTo(-0.2, 1);
  c.fill();
  c.restore();
}

export function pool(c: Brush, x: number, y: number, rx: number, ry: number, tint: string, power: number) {
  if (power < 0.003) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = Math.min(power, 1);
  c.translate(x, y);
  c.scale(rx, ry);
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  glow.addColorStop(0, tint);
  glow.addColorStop(0.27, tint + '8c');
  glow.addColorStop(1, tint + '00');
  c.fillStyle = glow;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

// A single drifting veil breaks up every beam at the same depth, so the
// rig can pan through the haze without dragging the texture with it.
let haze: OffscreenCanvas | undefined;
export function stageHaze(c: Brush, w: number, floor: number, time: number) {
  if (typeof OffscreenCanvas === 'undefined') return;
  if (!haze) {
    const tile = new OffscreenCanvas(512, 256);
    const layer = tile.getContext('2d');
    if (!layer) return;
    const grain = new OffscreenCanvas(256, 128);
    const noise = grain.getContext('2d');
    if (!noise) return;
    for (let scale = 8; scale <= 256; scale *= 2) {
      const pixels = noise.createImageData(scale, scale / 2);
      for (let i = 0; i < pixels.data.length; i += 4) pixels.data[i + 3] = 255 * seed(i + scale) ** 2;
      noise.putImageData(pixels, 0, 0);
      layer.globalAlpha = 0.43 * (8 / scale) ** 0.37;
      layer.drawImage(grain, 0, 0, scale, scale / 2, 0, 0, 512, 256);
    }
    haze = tile;
  }
  c.save();
  c.globalAlpha = 0.38;
  c.drawImage(haze, 64 + 62 * Math.sin(time * 0.086), 42 + 40 * Math.sin(time * 0.094), 384, 170, 0, 0, w, floor);
  c.restore();
}
