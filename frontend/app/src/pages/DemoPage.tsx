import { useEffect, useState } from 'react';
import Player from '../features/stems/player/Player';
import type { PlaybackRecord } from '../features/stems/player/types';
import { usePlayerPreferences } from '../features/local/usePlayerPreferences';

const stems = ['bass', 'drums', 'other', 'vocals'];
const title = 'Out Of The Woods';
// Measured from the bundled drums and accompaniment at 48 kHz.
const metadata = {
  trackArtworkSrc: import.meta.env.BASE_URL + 'demo-v1/woods.svg',
  separation: { music: { bpm: 122.5, tonic: 0, minor: false, keyChanges: [] } },
};
const defaults = { visualizer: 'beach', stems: [], spotlight: null };

export default function DemoPage() {
  const [record, setRecord] = useState<PlaybackRecord>();
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(0);
  const [volume, setVolume] = useState(1);
  const preferences = usePlayerPreferences(true, 'ktv420.demo.v1');
  useEffect(() => {
    document.title = title + ' · ktv420';
    const controller = new AbortController();
    const { signal } = controller;
    void Promise.all(
      stems.map(async (stem) => {
        const name = stem + '.mp3';
        const response = await fetch(import.meta.env.BASE_URL + 'demo-v1/' + name, { signal });
        if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/')) throw Error(name);
        const blob = await response.blob();
        if (!signal.aborted) setLoaded((n) => n + 1);
        return { name, path: 'demo/output/' + name, blob };
      }),
    )
      .then((files) => {
        if (!signal.aborted) setRecord({ md5: 'demo-v1', files });
      })
      .catch(() => {
        if (!signal.aborted) setError('Could not load demo.');
        controller.abort();
      });
    return () => controller.abort();
  }, []);
  return (
    <main className="iframe-page iframe-page--overlay iframe-page--player demo-page">
      <header className="demo-header">
        <a href="/" className="app-title">
          ktv420
        </a>
        <a href="/catalog">Catalog</a>
        <label>
          Volume{' '}
          <input
            aria-label="Listening volume"
            type="range"
            value={volume}
            min={0}
            max={1}
            step={0.01}
            onChange={(e) => setVolume(+e.target.value)}
            onDoubleClick={() => setVolume(1)}
          />
        </label>
      </header>
      <div className="iframe-content">
        {error ? (
          <p role="alert">
            {error} <button onClick={() => location.reload()}>Retry</button>
          </p>
        ) : record ? (
          <Player
            record={record}
            trackMetadata={metadata}
            title={title}
            masterVolume={volume}
            onPlaybackError={() => setError('Could not play demo.')}
            combinedVisualizerExpanded={preferences.combinedVisualizerExpanded}
            onCombinedVisualizerExpandedChange={preferences.setCombinedVisualizerExpanded}
            initialSettings={preferences.mixerSettings.current ?? defaults}
            onSettingsChange={preferences.rememberMixerSettings}
          />
        ) : (
          <p role="status">
            {title} · {loaded}/4
          </p>
        )}
      </div>
    </main>
  );
}
