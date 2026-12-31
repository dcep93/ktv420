import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chordSpans, chordWindow } from '../stems/player/chordSpans';

const frame = (time: number, chord: string) => ({ time, chord, confidence: chord === 'Unclear' ? 0 : .95 });

test('the timeline groups sustained chords, respects rests and stops at the track boundary', () => {
  const input = [frame(0, 'Unclear'), frame(1.3, 'B'), frame(2, 'B'), frame(4, 'Unclear'),
    frame(5, 'B'), frame(7, 'F#m(add9)'), frame(12, 'G')];
  const spans = chordSpans(input, 10, 1);
  assert.deepEqual(spans, [
    { time: 1.3, end: 4, chord: 'C' },
    { time: 5, end: 7, chord: 'C' },
    { time: 7, end: 10, chord: 'Gm(add9)' },
  ]);
  assert.equal(input[1].chord, 'B');
  assert.equal(chordWindow(spans, 0).current, undefined);
  assert.equal(chordWindow(spans, 1.3).current, spans[0]);
  assert.equal(chordWindow(spans, 4).current, undefined);
  assert.equal(chordWindow(spans, 4).upcoming[0], spans[1]);
  assert.equal(chordWindow(spans, 7).current, spans[2]);
  assert.equal(chordWindow(spans, 10).current, undefined);
  assert.equal(chordWindow(spans, 10).previous, spans[2]);
});

test('the strip matches the five-second past and fifteen-second future pitch window after arbitrary seeks', () => {
  const spans = chordSpans([frame(0, 'G'), frame(3, 'Unclear'), frame(8, 'C'), frame(10, 'Unclear'),
    frame(23, 'Am'), frame(26, 'Unclear'), frame(61, 'F')], 70, 0);
  assert.deepEqual(chordWindow(spans, 8).visible, [spans[1]]);
  assert.deepEqual(chordWindow(spans, 8.5).visible, [spans[1], spans[2]]);
  assert.deepEqual(chordWindow(spans, 40).visible, []);
  assert.equal(chordWindow(spans, 40).upcoming[0], spans[3]);
  assert.deepEqual(chordWindow(spans, 0).visible, spans.slice(0, 2));
  assert.deepEqual(chordWindow(spans, 0).upcoming, spans.slice(1));
});

test('a single sustained chord remains current throughout playback and seeks to the original entrance', () => {
  const spans = chordSpans([frame(0, 'Am')], 60, 0);
  const view = chordWindow(spans, 50);
  assert.deepEqual(view.current, { time: 0, end: 60, chord: 'Am' });
  assert.deepEqual(view.visible, spans);
  assert.deepEqual(view.upcoming, []);
  assert.deepEqual(chordSpans([frame(0, 'Unclear')], 60, 0), []);
});
