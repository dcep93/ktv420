import { sceneImage } from './sceneImage';

const proscenium = sceneImage(new URL('../../../../assets/fox-proscenium.webp', import.meta.url));

export function theatre(c: CanvasRenderingContext2D, w: number, h: number) {
  const frame = proscenium();
  if (!frame) return;
  const { naturalWidth: iw, naturalHeight: ih } = frame;
  // Keep the statuary in proportion on wide mixers. Only the central
  // swag stretches to span the opening. Crop the wings on narrow screens.
  const sy = -0.075 * h,
    height = h - sy;
  const width = (height * iw) / ih;
  const wing = Math.round(iw * 0.21);
  const dw = Math.min((width * wing) / iw, w * 0.31);
  const sw = Math.max(1, Math.round((dw * iw) / width));
  c.drawImage(frame, wing - sw, 0, sw, ih, 0, sy, dw, height);
  c.drawImage(frame, wing, 0, iw - wing * 2, ih, dw, sy, w - dw * 2, height);
  c.drawImage(frame, iw - wing, 0, sw, ih, w - dw, sy, dw, height);
}
