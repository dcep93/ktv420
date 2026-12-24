import { getTrack, transaction, type LocalTrack } from './library';
import { fetchLyrics, validLyrics, type Lyrics } from './lyrics';

// Capture can spend minutes separating stems. Resolve the optional lookup in
// parallel and include it in the same commit as the five verified MP3s.
export async function captureLyrics(id: string) {
  const track = await getTrack(id);
  if (!track || track.source !== 'spotify' || track.frames < track.sampleRate) return;
  return track.lyrics ?? await fetchLyrics(track);
}

// Only update the recording we started with. A late catalog lookup must never
// replace a local correction, restore deleted data or overwrite a recapture.
export function saveLyrics(track: Pick<LocalTrack, 'id' | 'createdAt'>, lyrics: Lyrics | null, missingOnly = false) {
  if (lyrics && !validLyrics(lyrics)) throw Error('Choose an LRC file with timed lyrics.');
  return transaction<boolean>(['tracks'], 'readwrite', (tx, done) => {
    const store = tx.objectStore('tracks');
    const request = store.get(track.id);
    request.onsuccess = () => {
      const current: LocalTrack | undefined = request.result;
      if (!current || current.createdAt !== track.createdAt || current.status !== 'ready' ||
          (missingOnly && current.lyrics)) return done(false);
      store.put({ ...current, lyrics });
      done(true);
    };
  });
}
