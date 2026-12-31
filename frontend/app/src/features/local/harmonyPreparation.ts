import { getPlaybackRecord, getTrack } from './library';
import { cacheChordTimeline, getCachedChordTimeline } from '../stems/services/indexedDbClient';
import { analyzeChordTimeline, CHORD_ANALYZER_VERSION, type ChordSnapshot } from '../stems/player/chordAnalyzer';
import { prepareStem } from '../stems/player/prepareStem';

/** Prefer pitched accompaniment plus bass. A single mix also works for
 * unseparated audio, or for tracks with no vocal stem at all. */
export function harmonySources<T extends { name: string; path: string }>(tracks: T[]) {
  const backing = tracks.find(t => /^other\.(mp3|wav)$/i.test(t.name));
  const bass = tracks.find(t => /^bass\.(mp3|wav)$/i.test(t.name));
  if (backing && bass) return [backing, bass];
  const mix = tracks.find(t => t.path.includes('/input/')) ?? backing;
  return mix ? [mix] : [];
}

function withLock<T>(name: string, signal: AbortSignal, run: () => Promise<T>) {
  signal.throwIfAborted();
  return globalThis.navigator?.locks ? navigator.locks.request(name, { signal }, run) : run();
}

type Analysis = {
  id: string;
  createdAt?: number;
  signal: AbortSignal;
  force?: boolean;
  background?: boolean;
  scan: () => Promise<ChordSnapshot[]>;
};

// The player can open a song while another tab is preparing it. Read the cache
// inside the per-song lock so only one of them has to run the worker.
export function recordingHarmony({ id, createdAt, signal, force, background, scan }: Analysis) {
  return withLock('ktv420-harmony/' + id, signal, async () => {
    if (!force) {
      const cached = await getCachedChordTimeline(id).catch(() => null);
      signal.throwIfAborted();
      // Older manual scans stored only the scan date. A recapture under the
      // same Spotify ID must never pick up its predecessor's analysis.
      if (cached?.analyzerVersion === CHORD_ANALYZER_VERSION &&
        (cached.recordingCreatedAt === createdAt ||
         (cached.recordingCreatedAt === undefined && createdAt !== undefined && cached.analyzedAt >= createdAt))) {
        return cached.timeline;
      }
    }
    const timeline = await scan();
    signal.throwIfAborted();
    try {
      await cacheChordTimeline(id, timeline, CHORD_ANALYZER_VERSION, createdAt);
    } catch (error) {
      // The active player can still show its results when storage is full.
      if (background) throw error;
      console.warn('Could not cache harmony', error);
    }
    return timeline;
  });
}

/** Serialize background decoding across Catalog, imports and the capture
 * worker. Playback uses its own decoded buffers and skips this queue. */
export async function prepareTrackHarmony(id: string, signal: AbortSignal, onProgress?: (fraction: number) => void) {
  await withLock('ktv420-harmony-background', signal, async () => {
    const track = await getTrack(id);
    signal.throwIfAborted();
    if (track?.status !== 'ready') throw Error('Recording no longer available.');
    await recordingHarmony({
      id, createdAt: track.createdAt, signal, background: true,
      scan: async () => {
        const record = await getPlaybackRecord(id);
        signal.throwIfAborted();
        if (record.createdAt !== track.createdAt) throw Error('Recording changed.');
        const files = harmonySources(record.files);
        if (!files.length) throw Error('Missing harmony source.');
        const decoder = new OfflineAudioContext(2, 1, track.sampleRate);
        const buffers: AudioBuffer[] = [];
        for (const file of files) {
          const bytes = await file.blob.arrayBuffer();
          signal.throwIfAborted();
          const buffer = await decoder.decodeAudioData(bytes);
          signal.throwIfAborted();
          if (record.playbackGain && record.playbackGain !== 1) await prepareStem(buffer, record.playbackGain);
          buffers.push(buffer);
        }
        return analyzeChordTimeline(buffers[0], { bass: buffers[1], signal, onProgress });
      },
    });
  });
}

// A completed capture or import must stay playable even if the page closes
// mid-scan. Catalog and playback retry anything that did not reach the cache.
export function queueTrackHarmony(id: string) {
  void prepareTrackHarmony(id, new AbortController().signal).catch(() => {});
}
