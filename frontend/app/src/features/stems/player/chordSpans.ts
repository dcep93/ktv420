import type { ChordSnapshot } from './chordAnalyzer';
import { transposeChord } from './lyricSheet';
import { FUTURE_WINDOW_SECONDS, PAST_WINDOW_SECONDS } from './types';

export type ChordSpan = { time: number; end: number; chord: string };

// The analyzer reports changes, including explicit gaps. Keep each new
// entrance after a gap, even if it repeats the preceding chord.
export function chordSpans(timeline: readonly ChordSnapshot[], duration: number, pitch: number) {
  const spans: ChordSpan[] = [];
  for (const [i, { time, chord }] of timeline.entries()) {
    const end = Math.min(duration, timeline[i + 1]?.time ?? duration);
    if (!chord || chord === 'Unclear' || end <= time) continue;
    const name = transposeChord(chord, pitch);
    const last = spans.at(-1);
    if (last?.chord === name && last.end === time) last.end = end;
    else spans.push({ time, end, chord: name });
  }
  return spans;
}

// The readout looks past long rests. The duration strip stays on the same
// scale and playhead as the pitch ribbon, including at the edges of the song.
export function chordWindow(spans: ChordSpan[], time: number) {
  let left = 0, right = spans.length;
  while (left < right) {
    const mid = (left + right) >>> 1;
    if (spans[mid].end <= time) left = mid + 1;
    else right = mid;
  }
  const current = spans[left]?.time <= time ? spans[left] : undefined;
  const next = current ? left + 1 : left;
  let first = left, last = left;
  while (first > 0 && spans[first - 1].end > time - PAST_WINDOW_SECONDS) first--;
  while (last < spans.length && spans[last].time < time + FUTURE_WINDOW_SECONDS) last++;
  return {
    previous: spans[left - 1],
    current,
    upcoming: spans.slice(next, next + 3),
    visible: spans.slice(first, last),
  };
}
