import { parseLrc, type LyricLine } from '../../local/lyrics';
import type { ChordSnapshot } from './chordAnalyzer';
import { transposedTonic } from './effects/music';

export type SheetLine = LyricLine & { words: { text: string; chords: string[] }[] };

const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const section = /^\[(?:(?:pre|post)[- ]?)?(?:intro|verse|chorus|bridge|hook|interlude|instrumental|breakdown|break|refrain|outro|(?:guitar )?solo)\b[^\]]*\]\s*/i;

export function transposeChord(chord: string, semitones: number) {
  if (!semitones) return chord;
  return chord.replace(/^[A-G]#?/, note => notes[transposedTonic({ tonic: notes.indexOf(note) }, semitones)]);
}

function lyricText(line: LyricLine) {
  const text = line.text.replace(section, '');
  // Some instrumental LRCs consist entirely of timed music symbols or labels.
  return /^(?:[♪♫♬🎵🎶….\s]*|\[music\]|\(?instrumental\)?)$/iu.test(text) ? '' : text;
}

export function hasLyricText(lrc?: string) {
  return !!lrc && parseLrc(lrc).some(lyricText);
}

// Enhanced LRC may time individual words, parts of words, or the end of
// the phrase. Interpolate untimed words between the available timestamps.
function wordTimes(line: LyricLine, starts: number[], end: number) {
  const times = new Array<number>(starts.length + 1);
  times[0] = line.time;
  let word = 0, anchor = 0;
  for (const mark of line.wordTimes ?? []) {
    while (word < starts.length && starts[word] < mark.index) word++;
    if (mark.time < times[anchor] || mark.time > end) continue;
    // Ignore syllable markers inside a word and keep it intact for wrapping.
    if (mark.index && mark.index < line.text.length && !/\s/.test(line.text.slice(mark.index - 1, mark.index + 1))) continue;
    times[word] = mark.time;
    anchor = word;
  }
  times[starts.length] ??= end;
  for (let left = 0, right = 1; right < times.length; right++) {
    if (times[right] === undefined) continue;
    const step = (times[right] - times[left]) / (right - left);
    for (let i = left + 1; i < right; i++) times[i] = times[left] + step * (i - left);
    left = right;
  }
  return times;
}

/** The lyric clock runs at source time plus shift. Tempo only changes how
 * quickly the playhead moves through this sheet, never where a chord falls. */
export function buildLyricSheet(lrc: string, timeline: readonly ChordSnapshot[], shift: number,
  duration: number, semitones: number): SheetLine[] {
  const lines = parseLrc(lrc, timeline.length > 0);
  let cursor = -1;
  return lines.map((line, index) => {
    const text = lyricText(line);
    const result: SheetLine = { time: line.time, text, words: [] };
    if (!text || !timeline.length) return result;
    const starts: number[] = [];
    for (const match of text.matchAll(/\S+/g)) {
      starts.push(match.index + line.text.length - text.length);
      result.words.push({ text: match[0], chords: [] });
    }
    const stop = lines[index + 1]?.time ?? duration + shift;
    const times = wordTimes(line, starts, stop);
    const end = Math.min(duration, times[starts.length] - shift);
    const start = times[0] - shift;
    if (end <= start) return result;

    // Repeat the chord still sounding at each entrance. An Unclear event
    // closes the previous chord without introducing a printed label.
    while (cursor + 1 < timeline.length && timeline[cursor + 1].time <= start + 1e-7) cursor++;
    let word = 0, last = '';
    for (let j = Math.max(cursor, 0); j < timeline.length; j++) {
      const { time, chord } = timeline[j];
      if (time >= end - 1e-7) break;
      if (!chord || chord === 'Unclear' || chord === last) continue;
      // The analyzer samples every 200 ms. Avoid carrying a chord into the
      // new phrase if it changes within half a hop of the line boundary.
      if (time < start && timeline[j + 1]?.time < Math.min(end, start + .1)) continue;
      while (word + 1 < starts.length && time + shift >= (times[word] + times[word + 1]) / 2) word++;
      result.words[word].chords.push(transposeChord(chord, semitones));
      last = chord;
    }
    return result;
  });
}
