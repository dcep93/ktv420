import { useEffect, useRef, useState } from 'react';
import { prepareCatalog } from '../features/local/catalogPreparation';
import { prepareTrackHarmony } from '../features/local/harmonyPreparation';
import { listTracks } from '../features/local/library';
import { fetchLyrics, lyricsCoolingDown } from '../features/local/lyrics';
import { saveLyrics } from '../features/local/lyricStorage';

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
      const tracks = await listTracks();
      signal.throwIfAborted();
      setRunning(true);
      const done = await prepareCatalog(tracks, {
        signal, retry: job.retry, attempted: attempted.current,
        lookup: fetchLyrics, save: saveLyrics,
        unavailable: () => lyricsCoolingDown() || navigator.onLine === false,
        analyze: prepareTrackHarmony, report: setStatus,
      });
      if (!signal.aborted) setComplete(done);
    }
    void navigator.locks.request('ktv420-lyrics', { signal }, prepare)
      .catch(() => { if (!signal.aborted) setStatus('Preparation interrupted. Your songs are safe.'); })
      .finally(() => { if (!signal.aborted) setRunning(false); });
    return () => controller.abort();
  }, [job]);
  if (!status) return null;
  return <div className="catalog-lyrics">
    <span role="status">{status}</span>
    {running ? <button onClick={() => { setJob({...job, paused: true}); setStatus('Lyrics and harmony paused'); setRunning(false); }}>Pause</button>
      : !complete && <button onClick={() => {
        if (!job.paused) attempted.current.clear();
        setJob({paused: false, retry: !job.paused || job.retry});
      }}>{job.paused ? 'Resume' : 'Retry missing'}</button>}
  </div>;
}
