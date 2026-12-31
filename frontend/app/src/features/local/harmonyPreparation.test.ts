import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHORD_ANALYZER_VERSION } from '../stems/player/chordAnalyzer';
import { cacheChordTimeline, getCachedChordTimeline } from '../stems/services/indexedDbClient';
import { harmonySources, prepareTrackHarmony, recordingHarmony } from './harmonyPreparation';
import { transaction, type LocalTrack } from './library';

const signal = () => new AbortController().signal;
const clear = [{ time: 0, confidence: .9, chord: 'A' }];
const unclear = [{ time: 0, confidence: 0, chord: 'Unclear' }];

test('background and player choose the same sources for stems, original mixes and instrumentals', () => {
  const input = { name: 'input.mp3', path: 'id/input/input.mp3' };
  const other = { name: 'other.mp3', path: 'id/output/other.mp3' };
  const bass = { name: 'bass.wav', path: 'id/output/bass.wav' };
  assert.deepEqual(harmonySources([input, bass, other]), [other, bass]);
  assert.deepEqual(harmonySources([input]), [input]);
  assert.deepEqual(harmonySources([other]), [other]);
  assert.deepEqual(harmonySources([]), []);
});

test('a cached scan without clear chords is complete and needs no decoding or lyrics', async () => {
  const track: LocalTrack = { id: 'silent', createdAt: 10, title: 'Test', artist: '', source: 'file',
    sampleRate: 44100, frames: 44100, bytes: 1, status: 'ready', lyrics: null };
  await transaction(['tracks'], 'readwrite', tx => { tx.objectStore('tracks').put(track); });
  await cacheChordTimeline(track.id, unclear, CHORD_ANALYZER_VERSION, track.createdAt);
  await prepareTrackHarmony(track.id, signal(), () => assert.fail('unexpected decode'));
  const cached = await recordingHarmony({ id: track.id, createdAt: track.createdAt, signal: signal(),
    scan: async () => assert.fail('unexpected analysis') });
  assert.deepEqual(cached, unclear);
});

test('previous manual analysis can be reused, and a re-scan or new recording replaces it', async () => {
  const id = 'reuse';
  await cacheChordTimeline(id, clear, CHORD_ANALYZER_VERSION);
  let runs = 0;
  const request = (createdAt: number, force = false) => recordingHarmony({ id, createdAt, force,
    signal: signal(), scan: async () => { runs++; return unclear; } });
  assert.deepEqual(await request(1), clear);
  assert.equal(runs, 0);
  assert.deepEqual(await request(1, true), unclear);
  await request(1);
  assert.equal(runs, 1);
  await request(2);
  assert.equal(runs, 2);
  assert.equal((await getCachedChordTimeline(id))?.recordingCreatedAt, 2);
  await cacheChordTimeline(id, clear, CHORD_ANALYZER_VERSION - 1, 2);
  await request(2);
  assert.equal(runs, 3);
});

test('an interrupted job cannot save partial results and the next player retries', async () => {
  const id = 'abort';
  const controller = new AbortController();
  await assert.rejects(recordingHarmony({ id, signal: controller.signal,
    scan: async () => { controller.abort(); return unclear; } }), { name: 'AbortError' });
  assert.equal(await getCachedChordTimeline(id), null);
  assert.deepEqual(await recordingHarmony({ id, signal: signal(), scan: async () => clear }), clear);
  await assert.rejects(recordingHarmony({ id, signal: signal(), force: true,
    scan: async () => { throw Error('scan failed'); } }), /scan failed/);
  assert.deepEqual((await getCachedChordTimeline(id))?.timeline, clear);
});
