import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareCatalog } from './catalogPreparation';
import type { LocalTrack } from './library';

const lyrics = { source: 'local' as const, lrc: '[00:01] test' };
function track(id: string, fields: Partial<LocalTrack> = {}): LocalTrack {
  return { id, title: id, artist: 'test', frames: 48000, sampleRate: 48000, bytes: 1,
    createdAt: 1, source: 'spotify', status: 'ready', ...fields };
}
function job(overrides: Partial<Parameters<typeof prepareCatalog>[1]> = {}): Parameters<typeof prepareCatalog>[1] {
  return {
    signal: new AbortController().signal, attempted: new Set(), retry: false,
    report() {}, unavailable: () => false, lookup: async () => lyrics,
    save: async () => true, analyze: async () => {}, ...overrides,
  };
}

test('harmony covers all ready recordings in sequence while lyric lookup is still pending', async () => {
  const ready = [track('new'), track('synced', { lyrics }), track('instrumental', { lyrics: null }), track('upload', { source: 'file' })];
  const tracks = ready.concat(track('processing', { status: 'processing' }));
  const analyzed: string[] = [], queried: string[] = [];
  let finish!: () => void;
  const hold = new Promise<void>(resolve => { finish = resolve; });
  let active = 0, concurrent = 0, status = '';
  const complete = await prepareCatalog(tracks, job({
    async lookup(track) { queried.push(track.id); await hold; return lyrics; },
    async analyze(id) {
      concurrent = Math.max(concurrent, ++active);
      await Promise.resolve();
      analyzed.push(id);
      active--;
      if (id === 'upload') finish();
    },
    report(text) { status = text; },
  }));
  assert.deepEqual(queried, ['new']);
  assert.deepEqual(analyzed, ready.map(t => t.id));
  assert.equal(concurrent, 1);
  assert.equal(complete, false);
  assert.equal(status, 'Lyrics 2/3 · Harmony 4/4');
});

test('a service cooldown and an unreadable song do not stop the other local scans', async () => {
  const analyzed: string[] = [], queried: string[] = [];
  let status = '';
  const complete = await prepareCatalog([track('one'), track('two')], job({
    async lookup(track) { queried.push(track.id); throw Error('429'); },
    unavailable: () => true,
    async analyze(id) { analyzed.push(id); if (id === 'one') throw Error('decode'); },
    report(text) { status = text; },
  }));
  assert.equal(complete, false);
  assert.deepEqual(queried, ['one']);
  assert.deepEqual(analyzed, ['one', 'two']);
  assert.match(status, /Harmony 1\/2 · Lyric service unavailable · 1 failed/);
});

test('pause aborts both queues and resume skips previously attempted misses during retry', async () => {
  const controller = new AbortController();
  const tracks = ['a', 'b', 'c'].map(id => track(id, { lyrics: null }));
  const attempted = new Set(['a']);
  const queried: string[] = [], analyzed: string[] = [], writes: string[] = [];
  const work = job({
    signal: controller.signal, attempted, retry: true,
    async lookup(track) { queried.push(track.id); return null; },
    async save(track, value, missingOnly) { writes.push(`${track.id} ${value} ${missingOnly}`); return true; },
    async analyze(id) { analyzed.push(id); controller.abort(); },
  });
  await assert.rejects(prepareCatalog(tracks, work), { name: 'AbortError' });
  assert.deepEqual(analyzed, ['a']);
  assert.deepEqual(queried, ['b']);
  assert.deepEqual(writes, []);
  await prepareCatalog(tracks, { ...work, signal: new AbortController().signal });
  assert.deepEqual(queried, ['b', 'b', 'c']);
  assert.deepEqual(writes, ['b null true', 'c null true']);
});
