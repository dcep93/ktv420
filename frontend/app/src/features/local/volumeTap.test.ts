import test from 'node:test';
import assert from 'node:assert/strict';
import { isVolumeDoubleTap, type VolumeTaps } from '../stems/player/volumeTap';

function slider() {
  const state: VolumeTaps = {};
  const touch = (type: string, time: number, x: number, fingers = type === 'touchend' ? 0 : 1) =>
    isVolumeDoubleTap(state, {
      type, timeStamp: time, touches: { length: fingers }, changedTouches: [{ clientX: x, clientY: 50 }],
    });
  const tap = (time: number, x: number, duration = 60) => {
    assert.equal(touch('touchstart', time, x), false);
    return touch('touchend', time + duration, x);
  };
  return { tap, touch };
}

test('two nearby taps reset on the second release only, independently for each stem', () => {
  const drums = slider(), bass = slider();
  assert.equal(drums.tap(0, 20), false);
  assert.equal(bass.tap(90, 20), false);
  assert.equal(drums.touch('touchstart', 200, 30), false);
  assert.equal(drums.touch('touchmove', 230, 34), false);
  assert.equal(drums.touch('touchend', 260, 32), true);
  assert.equal(drums.tap(320, 30), false);
});

test('slow taps, distant adjustments and long presses leave the native range in control', () => {
  const { tap } = slider();
  assert.equal(tap(0, 30), false);
  assert.equal(tap(650, 30), false);
  assert.equal(tap(750, 120), false);
  assert.equal(tap(850, 120, 320), false);
  assert.equal(tap(1200, 120), false);
});

test('a drag back to the thumb, a cancellation or a second finger breaks a tap pair', () => {
  for (const interrupt of ['drag', 'cancel', 'multitouch']) {
    const { tap, touch } = slider();
    assert.equal(tap(0, 80), false);
    touch('touchstart', 100, 80);
    if (interrupt === 'drag') touch('touchmove', 130, 120);
    if (interrupt === 'cancel') touch('touchcancel', 130, 80, 0);
    if (interrupt === 'multitouch') touch('touchstart', 130, 84, 2);
    assert.equal(touch('touchend', 150, 80), false, interrupt);
    assert.equal(tap(200, 80), false, interrupt);
  }
});
