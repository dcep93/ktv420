import { useEffect, useState } from 'react';
import Player from '../features/stems/player/Player';
import type { PlaybackRecord } from '../features/stems/player/types';
import type { Lyrics } from '../features/local/lyrics';
import lrc from './woods.lrc?raw';
import { usePlayerPreferences } from '../features/local/usePlayerPreferences';

const stems = ['bass', 'drums', 'other', 'vocals'];
const title = 'Out Of The Woods';
// Bind the timed lyrics to this exact recording without any runtime lookup.
const lyrics: Lyrics = { source: 'local', lrc };

const metadata = {
  // Original 2014 sleeve, Apple Music album 1440935467.
  trackArtworkSrc: import.meta.env.BASE_URL + 'demo-v1/1989-2014.jpg',
  // Measured from the bundled drums and accompaniment at 48 kHz.
  separation: { music: { bpm: 122.5, tonic: 0, minor: false, keyChanges: [] } },
};
const defaults = { visualizer: 'choreo', stems: [], spotlight: null };

export default function DemoPage() {
  const [record, setRecord] = useState<PlaybackRecord>();
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(0);
  const [showProgress, setShowProgress] = useState(false);
  const [volume, setVolume] = useState(1);
  const preferences = usePlayerPreferences(true, 'ktv420.demo.v1');
  useEffect(() => {
    if (record || error) return;
    const timer = window.setTimeout(() => setShowProgress(true), 250);
    return () => window.clearTimeout(timer);
  }, [record, error]);

  useEffect(() => {
    document.title = title + ' · ktv420';
    // iPadOS can identify as a Mac when requesting desktop sites.
    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (isIOS) {
      // Request media playback before creating the mixer so Silent Mode won't mute it.
      try {
        const { audioSession } = navigator as Navigator & { audioSession?: { type: string } };
        if (audioSession) audioSession.type = 'playback';
      } catch {
        // Keep the default routing if the browser rejects the session change.
      }
    }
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
            lyrics={lyrics}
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
            {title}{showProgress && ` · ${loaded}/${stems.length}`}
          </p>
        )}
      </div>
    </main>
  );
}
