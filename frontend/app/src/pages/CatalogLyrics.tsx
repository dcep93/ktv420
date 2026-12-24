import { useEffect, useRef, useState } from 'react';
import { listTracks } from '../features/local/library';
import { fetchLyrics, lyricsCoolingDown } from '../features/local/lyrics';
import { saveLyrics } from '../features/local/lyricStorage';

// Old libraries have no lyrics field. Persist a confirmed miss as null so
// revisiting the catalog only looks up new songs unless Retry is requested.
export function CatalogLyrics() {
  const attempted = useRef(new Set<string>());
  const [job, setJob] = useState({ paused: false, retry: false });
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);
  const [complete, setComplete] = useState(false);
  useEffect(() => {
    if (job.paused) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function prepare() {
      const tracks = (await listTracks()).filter(t => t.status === 'ready' && t.source === 'spotify');
      const missing = tracks.filter(t => !t.lyrics && !attempted.current.has(t.id) &&
        (job.retry || t.lyrics === undefined));
      if (signal.aborted || !tracks.length) return;
      let count = tracks.filter(t => t.lyrics).length;
      let errors = 0;
      setRunning(true);
      for (const [i, track] of missing.entries()) {
        signal.throwIfAborted();
        setStatus(`Preparing lyrics from LRCLIB · ${i + 1} / ${missing.length} · ${track.title}`);
        const lyrics = await fetchLyrics(track, signal).catch(error => {
          if (signal.aborted || lyricsCoolingDown() || navigator.onLine === false) throw error;
          errors++;
          return undefined;
        });
        signal.throwIfAborted();
        if (lyrics === undefined) continue;
        attempted.current.add(track.id);
        if (await saveLyrics(track, lyrics, true) && lyrics) count++;
      }
      if (signal.aborted) return;
      setComplete(count === tracks.length);
      setStatus(`Karaoke · ${count} of ${tracks.length} songs have timed lyrics${errors ? ` · ${errors} failed` : ''}`);
    }
    void navigator.locks.request('ktv420-lyrics', { signal }, prepare)
      .catch(() => { if (!signal.aborted) setStatus('Lyrics preparation interrupted. Your songs are safe.'); })
      .finally(() => { if (!signal.aborted) setRunning(false); });
    return () => controller.abort();
  }, [job]);
  if (!status) return null;
  return <div className="catalog-lyrics">
    <span role="status">{status}</span>
    {running ? <button onClick={() => { setJob({...job, paused: true}); setStatus('Lyrics preparation paused'); setRunning(false); }}>Pause</button>
      : !complete && <button onClick={() => {
        if (!job.paused) attempted.current.clear();
        setJob({paused: false, retry: !job.paused || job.retry});
      }}>{job.paused ? 'Resume' : 'Retry missing'}</button>}
  </div>;
}
