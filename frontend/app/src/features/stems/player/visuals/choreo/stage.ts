import { theatre } from '../theatre';
import { venueArt, skins, type SkinId } from './skins';

type Brush = CanvasRenderingContext2D;
export const floor = 788;
export function layout(w: number, skin: SkinId) {
  const water = skin === 'echo' || skin === 'nova';
  const span = skin === 'blaze' ? Math.max(.58 * w, w - 790) : w * (water ? .87 : .81);
  return { water, span, mid: w / 2, unit: Math.min(1000, w / 1.36) };
}

// Frame each wing at its native aspect ratio. Let the empty sky between
// them take up the extra width of a wide mixer, keeping the wheel round.
function panorama(c: Brush, w: number, plate: HTMLImageElement) {
  const { naturalWidth: iw, naturalHeight: ih } = plate;
  const cut = Math.round(iw * .28);
  const edge = Math.min(1000 * cut / ih, w * .36);
  c.drawImage(plate, 0, 0, cut, ih, 0, 0, edge, 1000);
  c.drawImage(plate, cut, 0, iw - 2 * cut, ih, edge, 0, w - 2 * edge, 1000);
  c.drawImage(plate, iw - cut, 0, cut, ih, w - edge, 0, edge, 1000);
}

// No clock, cue or stem values enter the scenery pass.
export function stage(c: Brush, w: number, skin: SkinId) {
  const plate = venueArt(skin, w / 1000).read();
  c.fillStyle = '#02030a';
  c.fillRect(0, 0, w, 1000);
  if (plate && skin !== 'blaze') return panorama(c, w, plate);

  // The Fox has an open proscenium. Its bare stage also provides a usable
  // venue if an image request fails while the show is running.
  const house = skins.find(item => item.id === skin)!.colors;
  const backdrop = c.createLinearGradient(0, 0, 0, 1000);
  backdrop.addColorStop(0, '#02030a');
  backdrop.addColorStop(.55, '#0c091b');
  backdrop.addColorStop(.787, house[0] + '44');
  backdrop.addColorStop(.788, '#292138');
  backdrop.addColorStop(.9, '#100c1b');
  backdrop.addColorStop(1, '#02030a');
  c.fillStyle = backdrop;
  c.fillRect(0, 0, w, 1000);
  if (skin === 'blaze') theatre(c, w, 1000);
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
