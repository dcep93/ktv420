import { Fragment, memo, useLayoutEffect, useMemo, useRef, useState, type PointerEventHandler, type RefObject } from 'react';
import { activeLine, validLyrics, type Lyrics } from '../../local/lyrics';
import type { PlayerProps } from './types';
import { buildLyricSheet, transposeChord, type SheetLine } from './lyricSheet';
import { ChordTimeline } from './ChordTimeline';
import { formatPlaybackTime } from './time';
import { chordAtTime, type ChordSnapshot } from './chordAnalyzer';
import './lyricOverlay.css';

export function LyricToggles({ visible, chords, canAnalyze, hasLyrics, onVisibleChange, onChordsChange }: {
  visible: boolean;
  chords: boolean;
  canAnalyze: boolean;
  hasLyrics: boolean;
  onVisibleChange: (value: boolean) => void;
  onChordsChange: (value: boolean) => void;
}) {
  return <div className="lyric-toggles">
    {visible && hasLyrics && <label title="Show analyzed chords above the words">
      <input type="checkbox" disabled={!canAnalyze} checked={chords}
        onChange={event => onChordsChange(event.target.checked)} />Chords
    </label>}
    <label><input type="checkbox" checked={visible} onChange={event => onVisibleChange(event.target.checked)} />Lyrics</label>
  </div>;
}

type Props = Pick<PlayerProps, 'lyrics'> & {
  title: string;
  currentTime: number;
  captureOffset: number;
  tempo: number;
  seek: (time: number) => void;
  onSave: PlayerProps['onSaveLyrics'];
  pitchCanvas?: RefObject<HTMLCanvasElement | null>;
  duration: number;
  pitch: number;
  timeline?: readonly ChordSnapshot[];
  status: string;
  scanning: boolean;
  onScan?: () => void;
  onRibbonSeek: PointerEventHandler<HTMLCanvasElement>;
};

function ChordTools({ timeline, currentTime, pitch, status, scanning, onScan }: Pick<Props,
  'currentTime' | 'pitch' | 'status' | 'scanning' | 'onScan'> & { timeline: readonly ChordSnapshot[] }) {
  const current = chordAtTime(timeline, currentTime);
  return <div className="chord-tools">
    {status ? <span role="status">{status}</span> : current && (
      <span aria-label="Detected chord" title={current.chord === 'Unclear'
        ? 'Not enough tonal evidence for a chord'
        : `${current.confidence >= .85 ? 'Strong' : 'Tentative'} chord estimate`}>
        Chord <strong>{transposeChord(current.chord, pitch)}</strong>
      </span>
    )}
    <button type="button" onClick={onScan} disabled={!onScan}>
      {scanning ? 'Cancel scan' : timeline.length ? 'Re-run harmony scan' : 'Analyze harmony'}
    </button>
  </div>;
}

function LyricTools({ lyrics, onSave }: Pick<Props, 'lyrics' | 'onSave'>) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!onSave) return null;
  const offset = lyrics?.offsetMs ?? 0;
  async function save(value: Lyrics | File) {
    setBusy(true);
    try {
      if (value instanceof File && value.size > 256 * 1024) throw Error('LRC files must be under 256 KiB.');
      const next: Lyrics = value instanceof File ? { source: 'local', lrc: await value.text() } : value;
      if (!validLyrics(next)) throw Error('Choose an LRC file with timed lines.');
      await onSave?.(next);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save lyrics.');
    } finally { setBusy(false); }
  }
  return <div className="lyric-tools">
    {lyrics && <>
      <button disabled={busy || offset <= -30000} aria-label="Show lyrics 0.1 seconds earlier"
        onClick={() => void save({...lyrics, offsetMs: Math.max(-30000, offset-100)})}>−</button>
      <button disabled={busy} title="Reset lyric timing" onClick={() => void save({...lyrics, offsetMs: 0})}>
        {offset > 0 ? '+' : ''}{(offset / 1000).toFixed(1)} s
      </button>
      <button disabled={busy || offset >= 30000} aria-label="Show lyrics 0.1 seconds later"
        onClick={() => void save({...lyrics, offsetMs: Math.min(30000, offset+100)})}>+</button>
    </>}
    <input hidden type="file" accept=".lrc" aria-label="Choose timed lyrics" ref={input} onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file) void save(file);
    }} />
    <button disabled={busy} onClick={() => input.current?.click()}>{lyrics ? 'Replace LRC' : 'Add LRC'}</button>
    {error && <span role="alert">{error}</span>}
  </div>;
}

// A chord label and its word wrap as a unit, even in portrait Watch mode.
const ChordLine = memo(function ChordLine({ words }: Pick<SheetLine, 'words'>) {
  return words.map(({ text, chords }, i) => <Fragment key={i}>
    {i > 0 && ' '}
    <span className="lyric-word">
      <span className="lyric-harmony">{chords.map((name, j) =>
        <span className="lyric-chord" key={j}>{name}</span>)}</span>
      <span>{text}</span>
    </span>
  </Fragment>);
});

// Keep the complete sheet scrollable while paused. Only the focus line and
// layout changes recenter it, never the player's per-frame clock updates.
const Sheet = memo(function Sheet({ lines, focus, singing, countdown, chords, seek, shift }: {
  lines: SheetLine[]; focus: number; singing: boolean; countdown: number; chords: boolean;
  seek: Props['seek']; shift: number;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const selected = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const box = viewport.current, line = selected.current;
    if (!box || !line) return;
    const center = () => {
      box.scrollTop = line.offsetTop - Math.max(0, (box.clientHeight - line.offsetHeight) / 2);
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(box);
    observer.observe(line);
    return () => observer.disconnect();
  }, [focus, lines, chords]);
  const tabStop = focus >= 0 ? focus : lines.reduce((last, line, i) => line.text ? i : last, -1);
  return <div className="lyric-lines" ref={viewport}
    onKeyDown={event => {
      // One tab stop for the whole song. Arrow through lines and press Enter to seek.
      if (!(event.target instanceof HTMLButtonElement)) return;
      const next = event.key === 'ArrowUp' ? event.target.previousElementSibling :
        event.key === 'ArrowDown' ? event.target.nextElementSibling : null;
      if (next instanceof HTMLButtonElement) {
        event.preventDefault();
        next.focus();
      }
    }}>
    {lines.map((line, index) => !line.text ? null : (
      <button key={index} type="button" className="lyric" dir="auto"
        ref={index === focus ? selected : undefined}
        tabIndex={index === tabStop ? 0 : -1}
        data-focus={index === focus || undefined}
        aria-current={index === focus && singing ? 'true' : undefined}
        onClick={event => {
          seek(line.time - shift);
          if (event.detail) event.currentTarget.blur();
        }}>
        {index === focus && countdown > 0 && <small>In {countdown} s</small>}
        {chords ? <ChordLine words={line.words} /> : line.text}
      </button>
    ))}
  </div>;
});

export function LyricOverlay({ lyrics, title, currentTime, captureOffset, tempo, duration, pitch,
  seek, onSave, pitchCanvas, onRibbonSeek, timeline, status, scanning, onScan }: Props) {
  const lrc = lyrics?.lrc;
  const shift = captureOffset - (lyrics?.offsetMs ?? 0) / 1000;
  const lines = useMemo(() => lrc ? buildLyricSheet(lrc, timeline ?? [], shift, duration, pitch) : [],
    [lrc, timeline, shift, duration, pitch]);
  const chords = useMemo(() => !!timeline?.some(frame => frame.chord !== 'Unclear'), [timeline]);
  const position = currentTime + shift;
  const index = activeLine(lines, position);
  const singing = !!lines[index]?.text;
  const focus = useMemo(() => singing ? index : lines.findIndex((line, i) => i > index && line.text),
    [lines, index, singing]);
  const countdown = !singing && focus >= 0 ? Math.ceil((lines[focus].time - position) / tempo) : 0;
  const hasWords = useMemo(() => lines.some(line => line.text), [lines]);
  const chordSheet = hasWords && timeline !== undefined;
  const showTimeline = !hasWords && chords && timeline !== undefined;
  return <div className={'lyric-overlay' + (hasWords ? ' lyric-sheet' : '') + (chordSheet && chords ? ' with-chords' : '')}
    role={hasWords ? 'region' : undefined} aria-label={hasWords ? (chordSheet ? 'Chord sheet' : 'Timed lyrics') : undefined}>
    {(onSave || chordSheet) && <div className="lyric-meta">
      {chordSheet && <ChordTools timeline={timeline} currentTime={currentTime} pitch={pitch}
        status={status} scanning={scanning} onScan={onScan} />}
      <LyricTools lyrics={lyrics} onSave={onSave} />
    </div>}
    {hasWords ? <Sheet lines={lines} focus={focus} singing={singing} countdown={countdown}
      chords={chords} shift={shift} seek={seek} /> :
      showTimeline ? <ChordTimeline timeline={timeline} currentTime={currentTime}
        duration={duration} pitch={pitch} seek={seek} /> : <div className="lyric-empty">
      <strong>{title}</strong>
      <span role="status">{status || (onSave ? 'Add an LRC file or retry missing lyrics in Catalog.' : 'No synced lyrics saved.')}</span>
      {duration > 0 && <div className="lyric-position">
        {formatPlaybackTime(currentTime)}
        <progress aria-label="Song progress" value={currentTime} max={duration} />
        {formatPlaybackTime(duration)}
      </div>}
    </div>}
    {pitchCanvas && <div className="lyric-pitch">
      <canvas ref={pitchCanvas} tabIndex={-1} aria-label="Vocals Pitch Ribbon" onPointerDown={onRibbonSeek} />
      <span>Pitch</span>
    </div>}
  </div>;
}
