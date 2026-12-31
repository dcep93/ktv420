import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildLyricSheet, hasLyricText } from '../stems/player/lyricSheet';
import { activeLine, parseLrc } from './lyrics';

const chord = (time: number, chord: string) => ({ time, chord, confidence: chord === 'Unclear' ? 0 : .95 });

test('instrumental placeholders do not displace the chord timeline', () => {
  const lrc = '[00:00][Intro]\n[00:02]♪ ♪\n[00:08][Instrumental]\n[00:10](Instrumental)';
  assert.equal(hasLyricText(lrc), false);
  assert.ok(buildLyricSheet(lrc, [], 0, 30, 0).every(line => !line.text));
  assert.equal(hasLyricText(lrc + '\n[00:12]Instrumental music'), true);
});

test('repeated cues cannot expand a small LRC into an unbounded number of word markers', () => {
  const lrc = '[00:01]'.repeat(1000) + '<00:01>hello '.repeat(100);
  assert.deepEqual(parseLrc(lrc, true), []);
});

test('untimed words share their line, sustained chords restart each line, and breaks stay blank', () => {
  const lrc = '[00:00][Intro]\n[00:01][Verse 1] one two three four\n[00:05]five six\n[00:07][Chorus]\n[00:09]';
  const sheet = buildLyricSheet(lrc, [chord(0, 'D'), chord(3, 'Em'), chord(6, 'A'), chord(7, 'B')], 0, 12, 0);
  assert.deepEqual(sheet.map(line => line.text), ['', 'one two three four', 'five six', '', '']);
  assert.deepEqual(sheet.map(line => line.words.map(word => word.chords)), [
    [], [['D'], [], ['Em'], []], [['Em'], ['A']], [], [],
  ]);
  assert.equal(sheet[activeLine(sheet, 7.1)].text, '');
  assert.equal(buildLyricSheet(lrc, [], 0, 0, 0)[1].text, 'one two three four');
});

test('enhanced LRC anchors survive global offsets and repeats and stop at phrase end', () => {
  const lrc = '[offset:+500]\n[00:01][00:09]<00:01> A <00:01.4>B  C <00:05>D<00:05.3>';
  const frames = [chord(0, 'F#'), chord(.9, 'C'), chord(2.7, 'G'), chord(4.5, 'B'), chord(5, 'F#'), chord(8.9, 'C')];
  const lines = buildLyricSheet(lrc, frames, 0, 20, 0);
  assert.deepEqual(lines.map(({ time, text }) => ({ time, text })), parseLrc(lrc));
  assert.deepEqual(lines.map(line => line.time), [.5, 8.5]);
  assert.deepEqual(lines[0].words, [
    { text: 'A', chords: ['F#'] }, { text: 'B', chords: ['C'] },
    { text: 'C', chords: ['G'] }, { text: 'D', chords: ['B'] },
  ]);
  assert.deepEqual(lines[1].words[1].chords, ['C']);
});

test('capture and lyric corrections align in source time and transposition keeps chord quality', () => {
  const lrc = '[00:04.50]left right\n[00:06.50]up down';
  const frames = [chord(0, 'Bmaj7'), chord(3, 'F#m(add9)'), chord(4, 'Csus4'), chord(6, 'G')];
  const sheet = buildLyricSheet(lrc, frames, 2.5, 6, 1);
  assert.deepEqual(sheet.map(line => line.words.map(word => word.chords)), [
    [['Cmaj7'], ['Gm(add9)']], [['C#sus4'], []],
  ]);
  assert.deepEqual(buildLyricSheet(lrc, frames, 2.5, 6, -1)[1].words[0].chords, ['Bsus4']);
  assert.equal(frames[0].chord, 'Bmaj7');
  assert.equal(sheet[0].time, 4.5);
});

test('unresolved sections and near-boundary changes do not create stray chord labels', () => {
  const frames = [chord(0, 'C'), chord(1.02, 'D'), chord(1.4, 'Unclear'), chord(1.8, 'D'), chord(2.6, 'G'),
    chord(3, 'Unclear'), chord(4.1, 'F')];
  const sheet = buildLyricSheet('[00:01]hold\n[00:03]brief pause', frames, 0, 5, 0);
  assert.deepEqual(sheet[0].words[0].chords, ['D', 'G']);
  assert.deepEqual(sheet[1].words.map(word => word.chords), [[], ['F']]);
});

test('timestamps inside words do not split lyrics or move the next word', () => {
  const lrc = '[00:01]<00:01>to<00:01.1>gether <00:04>here <00:03>again\n[00:07]';
  const sheet = buildLyricSheet(lrc, [chord(2, 'A'), chord(4, 'G')], 0, 9, 0);
  assert.deepEqual(sheet[0].words, [
    { text: 'together', chords: ['A'] }, { text: 'here', chords: ['G'] }, { text: 'again', chords: [] },
  ]);
});

test('a measured entrance ignores the instrumental lead-in before the first word', () => {
  const frames = [chord(0, 'G'), chord(2, 'E'), chord(3, 'D')];
  const sheet = buildLyricSheet('[00:00] <00:02> green <00:03> blue', frames, 0, 5, 0);
  assert.equal(sheet[0].time, 0);
  assert.deepEqual(sheet[0].words.map(word => word.chords), [['E'], ['D']]);
});
