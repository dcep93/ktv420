import test from 'node:test';
import assert from 'node:assert/strict';
import { SceneTravel } from '../stems/player/visuals/sceneTravel';
import { copyStemChannels, playbackBudget, prepareStem } from '../stems/player/prepareStem';

const panel = { isConnected: true } as HTMLCanvasElement;

test('Highway keeps time on the same canvas until the next song starts', () => {
  const travel = new SceneTravel();
  const old = {}, next = {};
  travel.frame('highway', panel, 119, true, 1000, 0.5, old);
  travel.bridge(true, 1000);
  // The outgoing player can still report playback, and the incoming engine
  // can be scheduled without having played its first sample yet.
  assert.equal(travel.frame('highway', panel, 120, true, 1020, 1, old), 119.01);
  travel.frame('highway', panel, 0, true, 1040, 1, next);
  assert.equal(travel.bridging, true);
  const expected = 119 + 0.5 * (0.04 + 1 / 30);
  const first = travel.frame('highway', panel, 0.01, true, 1300, 1, next);
  assert.ok(first !== null && Math.abs(first - expected) < 1e-9);
  assert.equal(travel.bridging, false);
  assert.ok(Math.abs(travel.frame('highway', panel, 0.51, true, 1800, 1, next)! - expected - 0.5) < 1e-9);
  travel.bridge(true, 1800);
  travel.clear();
  assert.equal(travel.frame('highway', panel, 7, false, 1900, 1, next), 7);
});

test('Rock Show holds the existing frame and a paused rewind starts at zero', () => {
  const travel = new SceneTravel();
  const old = {}, next = {};
  travel.frame('rock-show', panel, 60, true, 1000, 1, old);
  travel.bridge(true, 1000);
  assert.equal(travel.frame('rock-show', panel, 0, false, 1020, 1, next), null);
  assert.ok(travel.frame('rock-show', panel, 0.01, true, 1030, 1, next)! >= 60);
  travel.bridge(false, 1040);
  assert.equal(travel.frame('rock-show', panel, 0, false, 1050, 1, next), null);
  assert.equal(travel.frame('rock-show', panel, 0, false, 1060, 1, old), 0);
  assert.equal(travel.bridging, false);
});

test('a slow switch holds the last frame until a replacement is available', () => {
  const travel = new SceneTravel();
  const old = {}, next = {};
  travel.frame('highway', panel, 7, true, 1000, 1, old);
  travel.bridge(true, 1000);
  assert.equal(travel.frame('highway', panel, 0, false, 9100, 1, old), null);
  assert.equal(travel.bridging, true);
  assert.notEqual(travel.frame('highway', panel, 0, false, 9110, 1, next), null);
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
