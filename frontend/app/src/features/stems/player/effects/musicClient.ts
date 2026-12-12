import { transaction } from '../../../local/library';
import { isSongMusic, type SongMusic } from './music';
import type { Track } from '../types';
import { analyzeMusic, sampleMusic, type MusicSample } from './songAnalysis';

export async function analyzeInWorker(sample: MusicSample): Promise<SongMusic> {
  if (typeof Worker === 'undefined') return analyzeMusic(sample);
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./musicWorker.ts', import.meta.url), { type: 'module' });
    const finish = (music?: SongMusic) => {
      clearTimeout(timeout);
      worker.terminate();
      if (isSongMusic(music)) resolve(music);
      else reject(new Error('Song analysis unavailable.'));
    };
    const timeout = setTimeout(() => finish(), 10000);
    worker.onmessage = ({ data }) => finish(data);
    worker.onerror = worker.onmessageerror = () => finish();
    try {
      worker.postMessage(sample, [...new Set([sample.rhythm.buffer, sample.notes.buffer])]);
    } catch {
      finish();
    }
  });
}

const pending = new Map<string, Promise<SongMusic>>();

/** Old tracks and bundled demos have no capture metadata. Keep their cache
 * separate from the library so finishing a scan never reloads the player. */
export function cachedMusic(id: string, sample: () => MusicSample) {
  const key = 'music-v1/' + id;
  const active = pending.get(key);
  if (active) return active;
  const task = (async () => {
    const saved = await transaction<unknown>(['settings'], 'readonly', (tx, done) => {
      const read = tx.objectStore('settings').get(key);
      read.onsuccess = () => done(read.result);
    }).catch(() => null);
    if (isSongMusic(saved)) return saved;
    const result = await analyzeInWorker(sample());
    await transaction(['settings'], 'readwrite', (tx) => {
      tx.objectStore('settings').put(result, key);
    }).catch(() => {});
    return result;
  })().finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

/** Analyze only the separated rhythm and pitched accompaniment when available.
 * A single original also works on older layouts without named stems. */
export function musicForBuffers(id: string, tracks: Track[], buffers: Record<string, AudioBuffer>) {
  const key = [id, ...tracks.map((track) => track.blob.size)].join('-');
  return cachedMusic(key, () => {
    const original = tracks.find((track) => track.isInput) ?? tracks[0];
    const find = (name: string) => tracks.find((track) => track.name.split('.')[0].toLowerCase() === name);
    const channels = (track: Track) => {
      const source = buffers[track.id];
      return Array.from({ length: source.numberOfChannels }, (_, i) => source.getChannelData(i));
    };
    const accompaniment = [find('other'), find('bass')].flatMap((track) => (track ? channels(track) : []));
    return sampleMusic(
      buffers[original.id].sampleRate,
      channels(find('drums') ?? original),
      accompaniment.length ? accompaniment : channels(original)
    );
  });
}
