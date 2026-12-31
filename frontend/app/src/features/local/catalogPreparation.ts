import type { LocalTrack } from './library';
import type { Lyrics } from './lyrics';

type Preparation = {
  signal: AbortSignal;
  retry: boolean;
  attempted: Set<string>;
  report: (message: string) => void;
  lookup: (track: LocalTrack, signal: AbortSignal) => Promise<Lyrics | null>;
  unavailable: () => boolean;
  save: (track: LocalTrack, lyrics: Lyrics | null, missingOnly: boolean) => Promise<boolean>;
  analyze: (id: string, signal: AbortSignal, progress: (fraction: number) => void) => Promise<void>;
};

// The two queues have different constraints. Keep just one song's stems in
// memory at a time, and let local analysis continue through a LRCLIB outage.
export async function prepareCatalog(tracks: LocalTrack[], job: Preparation) {
  const { signal, attempted, retry } = job;
  signal.throwIfAborted();
  const ready = tracks.filter(track => track.status === 'ready');
  const songs = ready.filter(track => track.source === 'spotify');
  let found = songs.filter(track => track.lyrics).length;
  let analyzed = 0, errors = 0, offline = false;
  let lookup = '', scan = '';
  let nextUpdate = 0;
  function report(done = false) {
    if (signal.aborted || (!done && performance.now() < nextUpdate)) return;
    // Cached songs can finish in milliseconds. Don't render each cache hit or audio window.
    nextUpdate = performance.now() + 250;
    job.report([
      songs.length && `Lyrics ${found}/${songs.length}`,
      ready.length && `Harmony ${analyzed}/${ready.length}`,
      scan || lookup,
      offline && 'Lyric service unavailable',
      errors && `${errors} failed`,
    ].filter(Boolean).join(' · '));
  }

  async function lyrics() {
    for (const track of songs) {
      // A confirmed miss is stored as null. Only retry it on explicit request.
      if (track.lyrics || attempted.has(track.id) || (!retry && track.lyrics === null)) continue;
      signal.throwIfAborted();
      lookup = `Looking up ${track.title} on LRCLIB`;
      report();
      try {
        const result = await job.lookup(track, signal);
        signal.throwIfAborted();
        if (await job.save(track, result, true) && result) found++;
        attempted.add(track.id);
      } catch {
        signal.throwIfAborted();
        if (job.unavailable()) { offline = true; break; }
        errors++;
      }
    }
    lookup = '';
  }

  async function harmony() {
    for (const track of ready) {
      signal.throwIfAborted();
      scan = `Checking harmony for ${track.title}`;
      report();
      try {
        await job.analyze(track.id, signal, fraction => {
          scan = `Analyzing ${track.title} · ${Math.round(fraction * 100)}%`;
          report();
        });
        analyzed++;
      } catch {
        signal.throwIfAborted();
        errors++;
      }
      scan = '';
      report();
    }
  }

  await Promise.all([lyrics(), harmony()]);
  signal.throwIfAborted();
  report(true);
  return found === songs.length && analyzed === ready.length;
}
