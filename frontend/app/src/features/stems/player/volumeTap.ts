type Point = { clientX: number; clientY: number };
type Tap = { x: number; y: number; time: number };
export type VolumeTaps = { down?: Tap; previous?: Tap };

// Keep only coordinates and event times. Native range inputs handle their
// own drags and can consume both taps without firing click or dblclick.
export function isVolumeDoubleTap(
  taps: VolumeTaps,
  event: { type: string; timeStamp: number; touches: { length: number }; changedTouches: ArrayLike<Point> },
) {
  const { type, timeStamp: time, touches, changedTouches } = event;
  const point = changedTouches[0];
  const single = touches.length === (type === 'touchend' ? 0 : 1) && changedTouches.length === 1;
  if (single && type === 'touchstart') {
    taps.down = { x: point.clientX, y: point.clientY, time };
    return false;
  }

  const { down, previous } = taps;
  if (!single || !down || type === 'touchcancel' || time - down.time > 300 ||
      Math.hypot(point.clientX - down.x, point.clientY - down.y) > 12) {
    taps.down = taps.previous = undefined;
    return false;
  }
  if (type !== 'touchend') return false;

  taps.down = undefined;
  if (previous && time - previous.time <= 400 &&
      Math.hypot(down.x - previous.x, down.y - previous.y) <= 24) {
    taps.previous = undefined;
    return true;
  }
  taps.previous = { ...down, time };
  return false;
}
