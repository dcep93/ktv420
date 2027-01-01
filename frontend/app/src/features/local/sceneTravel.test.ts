import test from 'node:test';
import assert from 'node:assert/strict';
import { SceneTravel } from '../stems/player/visuals/sceneTravel';
import { copyStemChannels, playbackBudget, prepareStem } from '../stems/player/prepareStem';

test('only the advancing next song can take over a traveling scene', (t) => {
  let tick: FrameRequestCallback = () => assert.fail('missing frame');
  let removed = 0;
  const node = () => ({
    style: {},
    append() {},
    remove() {
      removed++;
    },
    getContext: () => null,
    isConnected: true,
    width: 2000,
    height: 1000,
    getBoundingClientRect: () => ({ width: 800, height: 400, top: 0, bottom: 400 }),
  });
  const globals = {
    window: { innerHeight: 800 },
    document: { body: node(), createElement: node },
    getComputedStyle: () => ({ borderRadius: '0px' }),
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      tick = callback;
      return 1;
    },
    cancelAnimationFrame: () => {},
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  t.mock.method(performance, 'now', () => 1000);
  const travel = new SceneTravel();
  const old = node() as unknown as HTMLCanvasElement,
    next = node() as unknown as HTMLCanvasElement;
  travel.frame('highway', old, 119, true, 1000, 0.5);
  travel.bridge();
  assert.equal(travel.frame('highway', old, 120, true, 1005), null);
  tick(1020);
  assert.equal(travel.frame('highway', next, 0, false, 1020), null);
  tick(1040);
  assert.equal(travel.frame('highway', next, 0, true, 1040), null);
  assert.equal(removed, 0);
  tick(1300); // Stalled decoder. Do not catch up on the next draw.
  const expected = 119 + 0.5 * (0.04 + 1 / 30);
  const first = travel.frame('highway', next, 0.01, true, 1300);
  assert.ok(first !== null && Math.abs(first - expected) < 1e-9);
  assert.equal(removed, 1);
  assert.equal(travel.bridging, false);
  assert.ok(Math.abs(travel.frame('highway', next, 0.51, true, 1800)! - expected - 0.5) < 1e-9);
  travel.bridge();
  travel.clear();
  assert.equal(removed, 2);
  assert.equal(travel.frame('highway', next, 7, false, 1900), 7);

  // Returning to the top of a playlist is paused. Don't wait for playback.
  travel.bridge(false);
  assert.equal(travel.frame('highway', next, 0, false, 1910), null);
  assert.equal(travel.frame('highway', old, 0, false, 1920), 0);
  assert.equal(travel.bridging, false);

  // A slow decode can freeze the transition but must not expose a blank frame.
  travel.bridge();
  tick(9100);
  assert.equal(travel.bridging, true);
  assert.notEqual(travel.frame('highway', next, 0, false, 9110), null);
  assert.equal(travel.bridging, false);
});

function buffer(...channels: Float32Array[]) {
  return {
    sampleRate: 40,
    length: channels[0].length,
    numberOfChannels: channels.length,
    getChannelData: (side: number) => channels[side],
  } as AudioBuffer;
}

test('incremental stem preparation preserves gain, RMS windows and independent stereo copies', async () => {
  const left = new Float32Array(257).fill(0.5);
  const right = new Float32Array(257).fill(-0.25);
  left[256] = 0;
  const stereo = buffer(left, right);
  let yields = 0;
  const pause = async () => {
    yields++;
  };
  const levels = await prepareStem(stereo, 0.5, pause);
  assert.ok(yields > 0);
  assert.equal(levels.length, 129);
  assert.equal(levels[0], Math.sqrt(0.625));
  assert.equal(levels[128], Math.sqrt(0.125));
  const mono = buffer(new Float32Array([0.2, -0.4]));
  const copies = await copyStemChannels([stereo, mono], pause);
  assert.deepEqual(copies, [left, right, mono.getChannelData(0), mono.getChannelData(0)]);
  assert.notEqual(copies[0].buffer, left.buffer);
  assert.notEqual(copies[2].buffer, copies[3].buffer);
  await assert.rejects(
    copyStemChannels(
      [stereo],
      playbackBudget(() => true),
    ),
    { name: 'AbortError' },
  );
});
