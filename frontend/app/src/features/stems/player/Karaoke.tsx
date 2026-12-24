import { useMemo, useRef, useState, type PointerEventHandler, type RefObject } from 'react';
import { activeLine, parseLrc, validLyrics, type Lyrics } from '../../local/lyrics';
import type { PlayerProps } from './types';
import './karaoke.css';

type Props = Pick<PlayerProps, 'lyrics'> & {
  title: string;
  currentTime: number;
  captureOffset: number;
  tempo: number;
  seek: (time: number) => void;
  onSave: PlayerProps['onSaveLyrics'];
  pitchCanvas: RefObject<HTMLCanvasElement | null>;
  timeCanvas: RefObject<HTMLCanvasElement | null>;
  onRibbonSeek: PointerEventHandler<HTMLCanvasElement>;
};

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

export function Karaoke({ lyrics, title, currentTime, captureOffset, tempo, seek, onSave,
  pitchCanvas, timeCanvas, onRibbonSeek }: Props) {
  const lrc = lyrics?.lrc;
  const lines = useMemo(() => lrc ? parseLrc(lrc) : [], [lrc]);
  const shift = captureOffset - (lyrics?.offsetMs ?? 0) / 1000;
  const position = currentTime + shift;
  const index = activeLine(lines, position);
  // A blank timestamp ends the previous phrase. Preview the next entrance
  // for the entire break, with a countdown in real seconds at this tempo.
  const singing = !!lines[index]?.text;
  const focus = useMemo(() => singing ? index : lines.findIndex((line, i) => i > index && line.text),
    [lines, index, singing]);
  const countdown = !singing && focus >= 0 ? Math.ceil((lines[focus].time - position) / tempo) : 0;
  const nearby = useMemo(() => {
    if (focus < 0) return [];
    const before = lines.slice(0,focus).filter(line => line.text).slice(-2);
    const after = lines.slice(focus + 1).filter(line => line.text).slice(0,2);
    return [before, [lines[focus]], after];
  }, [focus, lines]);
  return <div className="karaoke">
    <div className="karaoke-meta">
      <span>{lyrics?.source === 'lrclib' ? 'LRCLIB' : 'Karaoke'}</span>
      <LyricTools lyrics={lyrics} onSave={onSave} />
    </div>
    <div className="karaoke-words" aria-label="Timed lyrics">
      {focus < 0 ? <div className="karaoke-empty">
        <strong>{title}</strong>
        <span>{lines.length ? 'Instrumental outro' : onSave ? 'No synced lyrics saved · Add an LRC file or retry in Catalog' : 'No synced lyrics saved'}</span>
      </div> : nearby.map((group, row) => (
        <div className="lyric-group" data-row={row-1} key={row}>
          {group.map(({ text, time }, i) => (
            <button key={time+'-'+i} className="lyric" dir="auto"
              aria-current={row === 1 && singing ? 'true' : undefined}
              onClick={event => { seek(time - shift); if (event.detail) event.currentTarget.blur(); }}>
              {row === 1 && countdown > 0 && <small>In {countdown} s</small>}
              {text}
            </button>
          ))}
        </div>
      ))}
    </div>
    <div className="vocal-guides">
      <div><span>Pitch</span>
        <canvas ref={pitchCanvas} tabIndex={-1} aria-label="Vocals Pitch Ribbon" onPointerDown={onRibbonSeek} />
      </div>
      <div><span>Dynamics</span>
        <canvas ref={timeCanvas} tabIndex={-1} aria-label="Vocals Time Ribbon" onPointerDown={onRibbonSeek} />
      </div>
    </div>
  </div>;
}
