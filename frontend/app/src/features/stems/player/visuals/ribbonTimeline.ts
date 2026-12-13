import { AMPLITUDE_WINDOW_SECONDS, PAST_WINDOW_SECONDS, FUTURE_WINDOW_SECONDS } from '../types';
export const RIBBON_WINDOW = PAST_WINDOW_SECONDS + FUTURE_WINDOW_SECONDS;
const paintedTimes = new WeakMap<HTMLCanvasElement, number>();

/** Keep the visible frame's origin until it is repainted, including across seeks. */
export function rememberRibbonFrame(canvas: HTMLCanvasElement, time: number) {
  paintedTimes.set(canvas, time);
}

export function ribbonSeekTime(canvas: HTMLCanvasElement, clientX: number, duration: number): number | null {
  const time = paintedTimes.get(canvas);
  const rect = canvas.getBoundingClientRect();
  if (time === undefined || !rect.width || !canvas.offsetWidth || !canvas.clientWidth) return null;
  // Pointer coordinates include the border and CSS scaling; the plot does not.
  const scale = rect.width / canvas.offsetWidth;
  const x = (clientX - rect.left) / scale - canvas.clientLeft;
  const fraction = Math.max(0, Math.min(1, x / canvas.clientWidth));
  return Math.max(0, Math.min(duration, time + fraction * RIBBON_WINDOW - PAST_WINDOW_SECONDS));
}

export function ribbonX(index: number, time: number, width: number, step = AMPLITUDE_WINDOW_SECONDS) {
  return (index * step - time + PAST_WINDOW_SECONDS) / RIBBON_WINDOW * width;
}
export function ribbonRange(time: number, step = AMPLITUDE_WINDOW_SECONDS) {
  return { first: Math.floor((time - PAST_WINDOW_SECONDS) / step) - 1,
    last: Math.ceil((time + FUTURE_WINDOW_SECONDS) / step) + 1 };
}
