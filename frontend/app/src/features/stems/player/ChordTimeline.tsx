import { useMemo } from 'react';
import type { ChordSnapshot } from './chordAnalyzer';
import { chordSpans, chordWindow, type ChordSpan } from './chordSpans';
import { formatPlaybackTime } from './time';
import { PAST_WINDOW_SECONDS } from './types';
import { RIBBON_WINDOW } from './visuals/ribbonTimeline';
import './chordTimeline.css';

type Props = {
  timeline: readonly ChordSnapshot[];
  currentTime: number;
  duration: number;
  pitch: number;
  seek: (time: number) => void;
};

const upcomingLabels = ['Next', 'Then', 'Later'];

function timestamp(time: number) {
  const tenths = Math.round(time * 10);
  return `${formatPlaybackTime(tenths / 10)}.${tenths % 10}`;
}

export function ChordTimeline({ timeline, currentTime, duration, pitch, seek }: Props) {
  const spans = useMemo(() => chordSpans(timeline, duration, pitch), [timeline, duration, pitch]);
  const { previous, current, upcoming, visible } = chordWindow(spans, currentTime);
  const position = (time: number) =>
    Math.min(100, Math.max(0, (time - currentTime + PAST_WINDOW_SECONDS) * 100 / RIBBON_WINDOW));
  const chordButton = (span: ChordSpan, label: string) => (
    <button type="button" key={span.time} aria-current={span === current || undefined}
      title={`Jump to ${span.chord} at ${timestamp(span.time)}`} onClick={() => seek(span.time)}>
      <small>{label}</small>
      <strong style={{ fontSize: `min(30cqh, ${130 / span.chord.length}cqw, 4.5rem)` }}>{span.chord}</strong>
      <span>{timestamp(span.time)}</span>
    </button>
  );
  return <div className="chord-timeline" role="region" aria-label="Chord timeline">
    <div className="chord-events">
      {!current && !upcoming.length && previous && chordButton(previous, 'Last')}
      {current ? chordButton(current, 'Now') : <div className="chord-gap">
        <small>Now</small><strong role="img" aria-label="No clear chord">—</strong><span>{timestamp(currentTime)}</span>
      </div>}
      {upcoming.map((span, i) => chordButton(span, upcomingLabels[i]))}
    </div>
    <div className="chord-strip" aria-hidden="true">
      {visible.map(span => <span key={span.time}
        data-state={span === current ? 'now' : span.end <= currentTime ? 'past' : 'next'}
        style={{ left: position(span.time) + '%', right: 100 - position(span.end) + '%' }} />)}
      <i style={{left: PAST_WINDOW_SECONDS * 100 / RIBBON_WINDOW + '%'}} />
    </div>
  </div>;
}
