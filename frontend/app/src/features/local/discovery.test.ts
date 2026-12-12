import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesStatus } from './playlistFilter';
import { recentTracks, rememberPosition } from './recents';
import { SceneTravel } from '../stems/player/visuals/sceneTravel';
import { canvasResolution } from '../stems/player/visuals/canvas';
import { isCinema } from '../stems/player/visuals/cinema/render';

test('readiness filters leave the playlist with its original row indices', () => {
  const rows = ['ready', 'missing', 'captured', 'ready', 'processing', 'error'];
  for (const [filter, indices] of Object.entries({
    Ready: [0, 3],
    Missing: [1],
    Processing: [2, 4],
    Failed: [5],
    All: [0, 1, 2, 3, 4, 5],
  })) {
    assert.deepEqual(
      rows.flatMap((row, i) => (matchesStatus(row, filter) ? [i] : [])),
      indices,
    );
  }
});
test('history isolates duplicate rows and discards corrupt or excessive entries', (t) => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let saved = 'not valid';
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => saved,
      setItem: (_: string, v: string) => {
        saved = v;
      },
    },
  });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'localStorage', prior);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  const song = { path: 'album/' + 'A'.repeat(22), id: 'spotify-x', seconds: 42 };
  assert.deepEqual(recentTracks(), []);
  for (let row = 0; row < 15; row++) rememberPosition({ ...song, row });
  rememberPosition({ ...song, row: 9, seconds: 88 });
  rememberPosition({ ...song, row: 11, path: 'bogus' });
  assert.equal(recentTracks().length, 12);
  assert.deepEqual(recentTracks().slice(0, 2), [
    { ...song, row: 9, seconds: 88 },
    { ...song, row: 14 },
  ]);
});
test('TV resolution stays within 4K and disconnected scenes do not carry a clock', () => {
  const travel = new SceneTravel();
  const canvas = { isConnected: false } as HTMLCanvasElement;
  assert.deepEqual(canvasResolution(3840, 2160, 2, 8294400), { width: 3840, height: 2160 });
  assert.equal(travel.frame('highway', canvas, 119, true, 1000), 119);
  travel.bridge();
  assert.equal(travel.frame('highway', canvas, 0, false, 1200), 0);
  assert.equal(isCinema('highway'), true);
  assert.equal(isCinema('toString'), false);
});
