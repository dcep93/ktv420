import { theatre } from '../theatre';
import { venueArt, type SkinId } from './skins';

type Brush = CanvasRenderingContext2D;
export const floor = 788;
export function layout(w: number, skin: SkinId) {
  const water = skin === 'echo' || skin === 'nova';
  const span = skin === 'blaze' ? Math.max(.58 * w, w - 790) : w * (water ? .87 : .81);
  return { water, span, mid: w / 2, unit: Math.min(1000, w / 1.36) };
}

// Keep the wings in proportion and let the open sky take up the extra
// width of a wide mixer. The lake horizons sit just behind the fixtures.
function panorama(c: Brush, w: number, plate: HTMLImageElement, skin: SkinId) {
  const { naturalWidth: iw, naturalHeight: ih } = plate;
  const horizon = skin === 'echo' ? .822 : skin === 'nova' ? .836 : undefined;
  const cut = Math.round(iw * (horizon && iw < ih ? .355 : .28));
  const edge = Math.min(1000 * cut / ih, w * .36);
  function strip(y: number, height: number, top: number, size: number) {
    c.drawImage(plate, 0, y, cut, height, 0, top, edge, size);
    c.drawImage(plate, cut, y, iw - 2 * cut, height, edge, top, w - 2 * edge, size);
    c.drawImage(plate, iw - cut, y, cut, height, w - edge, top, edge, size);
  }
  if (!horizon) return strip(0, ih, 0, 1000);
  const shore = Math.round(ih * horizon);
  const water = floor - 26;
  strip(0, shore, 0, water);
  strip(shore, ih - shore, water, 1000 - water);
}

function drawVenue(c: Brush, w: number, skin: SkinId) {
  const plate = venueArt(skin, w / 1000).read();
  c.fillStyle = '#02030a';
  c.fillRect(0, 0, w, 1000);
  if (plate && skin !== 'blaze') return panorama(c, w, plate, skin);

  // The Fox has an open proscenium. Its bare stage also provides a usable
  // venue if an image request fails while the show is running.
  const backdrop = c.createLinearGradient(0, 0, 0, 1000);
  backdrop.addColorStop(0, '#02030a');
  backdrop.addColorStop(.55, '#0c091b');
  backdrop.addColorStop(.787, '#191425');
  backdrop.addColorStop(.788, '#292138');
  backdrop.addColorStop(.9, '#100c1b');
  backdrop.addColorStop(1, '#02030a');
  c.fillStyle = backdrop;
  c.fillRect(0, 0, w, 1000);
  if (skin === 'blaze') theatre(c, w, 1000);
}

// Amount of the original color and brightness to keep at the wings.
const grades: Record<SkinId, [saturation: number, brightness: number]> = {
  ny26: [.84, .94],
  blaze: [.68, .64],
  echo: [.9, .98],
  nova: [.95, 1],
  vesper: [.77, .77],
  midnight: [.95, .93],
  redrocks: [.73, .8],
  abyss: [.7, .82],
  orrery: [.95, .89],
  kasbah: [.71, .68],
  neon: [.72, .71],
  frost: [.59, .61],
};

// The beams add RGB to whatever is behind them. Neutralize the center of
// the cached scenery, keeping more color at the edges and in the corners.
export function stage(c: Brush, w: number, skin: SkinId) {
  c.save();
  drawVenue(c, w, skin);
  const [saturation, brightness] = grades[skin];
  const edge = `rgba(0,0,0,${1 - saturation})`;
  const center = `rgba(0,0,0,${1 - saturation * .45})`;
  const mask = c.createLinearGradient(0, 0, w, 0);
  mask.addColorStop(.06, edge);
  mask.addColorStop(.26, center);
  mask.addColorStop(.74, center);
  mask.addColorStop(.94, edge);
  c.globalCompositeOperation = 'saturation';
  c.fillStyle = mask;
  c.fillRect(0, 0, w, 1000);
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha = 1 - brightness;
  c.fillStyle = '#02030a';
  c.fillRect(0, 0, w, 1000);
  c.restore();
}

const scenery = new WeakMap<HTMLCanvasElement, { image: HTMLCanvasElement; skin: SkinId; ready: boolean }>();
export function backdrop(canvas: HTMLCanvasElement, c: Brush, w: number, skin: SkinId) {
  if (typeof document === 'undefined') return stage(c, w, skin);
  const ready = venueArt(skin, w / 1000).prepare();
  let cached = scenery.get(canvas);
  if (cached?.ready && !ready) {
    c.drawImage(cached.image, 0, 0, w, 1000);
    return;
  }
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
