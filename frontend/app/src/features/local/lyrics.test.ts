import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, type TestContext } from 'node:test';
import { activeLine, fetchLyrics, parseLrc, validLyrics } from './lyrics';

test('LRC offsets apply globally, repeated stamps sort, and empty cues clear the display', () => {
  const lines = parseLrc('\uFEFF[ar:Test]\r\n[01:02.005] [0:04.5] <00:04.500>repeat\n[00:05]\n[00:01.25] first\n[offset:+250]');
  assert.deepEqual(lines, [
    { time: 1, text: 'first' }, { time: 4.25, text: 'repeat' }, { time: 4.75, text: '' }, { time: 61.755, text: 'repeat' },
  ]);
  assert.deepEqual(parseLrc('[offset:-150]\n[0:00:10] OK\n[0:61] invalid'), [{ time: 0.25, text: 'OK' }]);
  assert.deepEqual([0, 1, 4.24, 4.25, 5, 65, 2].map(t => activeLine(lines, t)), [-1, 0, 0, 1, 2, 3, 0]);
  assert.equal(activeLine([], 0), -1);
  assert.equal(activeLine(parseLrc('[00:15.90]Enter'), (15.9 + .3) - .3), 0);
});

test('the demo bundles timed lines, a vocal break and an outro for its 235.8 s recording', () => {
  const lrc = readFileSync(new URL('../../pages/woods.lrc', import.meta.url), 'utf8');
  assert.ok(validLyrics({ source: 'local', lrc }));
  assert.ok(!lrc.includes('\\'));
  const lines = parseLrc(lrc);
  assert.equal(lines.filter(line => line.text).length, 107);
  assert.ok(lines.every((line, i) => line.time < 235.8 && (!i || line.time > lines[i - 1].time)));
  assert.equal(activeLine(lines, 10), -1);
  assert.equal(activeLine(lines, 10.59), 0);
  // Each repetition has its own supplied timestamp, even for closely spaced lines.
  assert.deepEqual(lines.slice(10, 13).map(line => line.time), [52.59, 53.1, 55.25]);
  assert.equal(activeLine(lines, 53.09), 10);
  assert.equal(activeLine(lines, 53.1), 11);
  assert.equal(lines[activeLine(lines, 169)].text, '');
  assert.ok(lines[activeLine(lines, 172)].text);
  assert.equal(lines[activeLine(lines, 231)].text, '');
});

const lrc = '[00:01.20] test';
test('storage accepts bounded timed lyrics, known sources, valid identifiers and timing corrections', () => {
  const local = { source: 'local', lrc };
  assert.equal(validLyrics(local), true);
  assert.equal(validLyrics({ source: 'lrclib', id: 42, lrc, offsetMs: -30000 }), true);
  for (const bad of [null, {}, { source: 'lrclib', lrc }, { source: 'lrclib', id: -1, lrc },
    { ...local, offsetMs: 30001 }, { ...local, offsetMs: NaN }, { ...local, source: 'other' },
    { ...local, lrc: '[00:00]  \nplain' }, { ...local, lrc: lrc + '語'.repeat(90000) },
    { ...local, lrc: '[00:01]'.repeat(5001) + 'too many' }]) assert.equal(validLyrics(bad), false);
});

const track = { title: 'Test Song', artist: 'Singer', frames: 48000 * 180, sampleRate: 48000 };
const result = { trackName: track.title, artistName: track.artist, duration: 180, syncedLyrics: lrc, id: 42 };
const missing = () => new Response(null, { status: 404 });

let now = Date.now();
function service(t: TestContext, ...replies: Response[]) {
  const calls: URL[] = [];
  t.mock.method(Date, 'now', () => now += 1000);
  t.mock.method(globalThis, 'fetch', async (input: string, options: RequestInit) => {
    assert.equal(options.credentials, 'omit');
    assert.match(new Headers(options.headers).get('Lrclib-Client')!, /ktv420/);
    assert.ok(options.signal);
    calls.push(new URL(input));
    const reply = replies.shift();
    assert.ok(reply, 'unexpected request');
    return reply;
  });
  return calls;
}

test('exact lookup sends metadata only and returns a minimal local record', async t => {
  const calls = service(t, Response.json(result));
  assert.deepEqual(await fetchLyrics(track), { source: 'lrclib', lrc, id: 42 });
  assert.equal(calls[0].origin + calls[0].pathname, 'https://lrclib.net/api/get');
  assert.deepEqual(Object.fromEntries(calls[0].searchParams), { track_name: track.title, artist_name: track.artist, duration: '180' });
  assert.equal(await fetchLyrics({ ...track, artist: '' }), null);
  await assert.rejects(fetchLyrics(track, AbortSignal.abort()), { name: 'AbortError' });
  assert.equal(calls.length, 1);
});

test('search preserves the live date and venue even when the query broadens', async t => {
  const title = 'Brown-Eyed Women - Live at Barton Hall, Cornell University, Ithaca, NY 5/8/77';
  const artist = 'Grateful Dead';
  const live = { ...result, trackName: title, artistName: artist };
  const wrong = ['Brown-Eyed Women', title.replace('5/8', '5/9'), title.replace('Barton Hall', 'Other Hall')];
  const calls = service(t, missing(), Response.json(wrong.map(trackName => ({ ...live, trackName }))),
    Response.json([{ ...live, trackName: title.replace('Brown-Eyed', 'Brown Eyed') }]));
  assert.equal((await fetchLyrics({ ...track, title, artist }))?.id, 42);
  assert.equal(calls[1].pathname, '/api/search');
  assert.match(calls[1].searchParams.get('track_name')!, /barton hall/);
  assert.equal(calls[2].searchParams.get('q'), 'brown eyed women grateful dead');
});

test('remaster and multiple artist fallback prefers full credits then closest duration', async t => {
  const artist = 'Singer, Guest';
  const calls = service(t, Response.json({ ...result, syncedLyrics: null }), Response.json([
    result, { ...result, artistName: artist, duration: 182, id: 50 }, { ...result, artistName: artist, duration: 181, id: 51 },
  ]));
  assert.equal((await fetchLyrics({ ...track, title: 'Test Song (2010 Remaster)', artist }))?.id, 51);
  assert.equal(calls[1].searchParams.get('artist_name'), 'singer');
  assert.equal(calls[1].searchParams.get('track_name'), 'test song');
});

test('rejects the wrong recording, unsynced text, instrumental results and mismatched artists', async t => {
  service(t, Response.json({ ...result, duration: 182.1 }), Response.json([
    ...['Acoustic', 'Remix', 'Live'].map(version => ({ ...result, trackName: 'Test Song - ' + version })),
    { ...result, artistName: 'Other' }, { ...result, syncedLyrics: 'plain' }, { ...result, instrumental: true },
  ]), Response.json([]));
  assert.equal(await fetchLyrics(track), null);
});

test('transient failures reject and Retry-After prevents the next job contacting the service', async t => {
  const calls = service(t, new Response(null, { status: 503 }),
    new Response(null, { status: 429, headers: { 'Retry-After': '60' } }), Response.json(result));
  await assert.rejects(fetchLyrics(track), /503/);
  await assert.rejects(fetchLyrics(track), /429/);
  await assert.rejects(fetchLyrics(track), /busy/);
  assert.equal(calls.length, 2);
  now += 75000;
  assert.equal((await fetchLyrics(track))?.id, result.id);
});

test('keyword fallback accepts an optional leading article in the band name', async t => {
  service(t, missing(), Response.json([]), Response.json([{...result, artistName: 'The Test Band'}]));
  assert.equal((await fetchLyrics({...track, artist:'Test Band'}))?.id, 42);
});
