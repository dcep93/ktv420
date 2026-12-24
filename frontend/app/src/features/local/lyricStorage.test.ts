import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getTrack, transaction, deleteTrack, type LocalTrack } from './library';
import { saveLyrics } from './lyricStorage';

test('late lyric lookups preserve corrections and never revive or modify a replaced recording', async () => {
  const track: LocalTrack = { id: 'spotify-a', status: 'ready', artist: 'Artist', title: 'Track',
    createdAt: 1, sampleRate: 48000, frames: 480000, bytes: 2000, source: 'spotify' };
  const local = { source: 'local' as const, lrc: '[00:01]First\n[00:03]Next', offsetMs: 200 };
  await transaction(['tracks'], 'readwrite', tx => { tx.objectStore('tracks').put(track); });
  assert.ok(await saveLyrics(track, null, true));
  assert.ok(await saveLyrics(track, local));
  assert.equal(await saveLyrics(track, null, true), false);
  assert.equal(await saveLyrics({...track, createdAt: 2}, null), false);
  assert.deepEqual(await getTrack(track.id), {...track, lyrics: local});
  await deleteTrack(track.id);
  assert.equal(await saveLyrics(track, local), false);
  assert.equal(await getTrack(track.id), undefined);
});
