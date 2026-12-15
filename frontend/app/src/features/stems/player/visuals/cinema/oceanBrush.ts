export type Brush = CanvasRenderingContext2D;
export const tau = Math.PI * 2;
export function oval(c: Brush, x: number, y: number, w: number, h: number, paint: string | CanvasGradient, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, tau);
  c.fillStyle = paint;
  c.fill();
}
export function shade(c: Brush, y: number, y2: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, y, 0, y2);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}
// Paint into the current silhouette before adding the eyes and markings.
// A stronger light reveals the upper flank without washing out the belly.
export function illuminate(c: Brush, top: number, bottom: number, intensity: number) {
  if (intensity <= 0) return;
  c.fillStyle = shade(
    c,
    top,
    bottom,
    `rgba(180,255,252,${0.64 * intensity})`,
    `rgba(92,212,242,${0.23 * intensity})`,
    '#4ab8ed00',
  );
  c.fill();
}
export function flank(c: Brush, x: number, y: number, size: number, dir: number, tilt: number) {
  c.save();
  c.translate(x, y);
  c.scale(size * dir, size);
  c.rotate(tilt);
}
