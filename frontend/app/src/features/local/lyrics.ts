export type Lyrics = { lrc: string; source: 'lrclib' | 'local'; id?: number; offsetMs?: number };
export type LyricLine = { time: number; text: string; wordTimes?: { index: number; time: number }[] };

const maxBytes = 256 * 1024;

function milliseconds(minutes: string, seconds: string, fraction = '') {
  return Number(minutes) * 60000 + Number(seconds) * 1000 + Number(fraction.padEnd(3, '0'));
}

export function parseLrc(lrc: string, includeWordTimes = false): LyricLine[] {
  if (lrc.length > maxBytes || new TextEncoder().encode(lrc).length > maxBytes) return [];
  // A positive LRC offset means the lines appear earlier. It applies to the entire file.
  const offset = Number(lrc.match(/^[^\S\r\n]*\[offset:[ \t]*([+-]?\d{1,6})[ \t]*\][ \t]*$/im)?.[1] ?? 0);
  const stamp = /\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]\s*/y;
  const lines: LyricLine[] = [];
  let expandedLength = 0;
  for (const row of lrc.split(/\r\n?|\n/)) {
    const line = row.trim();
    const times: number[] = [];
    let start = 0;
    for (let match = stamp.exec(line); match; match = stamp.exec(line)) {
      times.push(milliseconds(match[1], match[2], match[3]));
      start = stamp.lastIndex;
      if (lines.length + times.length > 5000) return [];
    }
    if (!times.length) continue;
    // Each repeat expands into a full set of timed words in the sheet.
    expandedLength += times.length * (line.length - start);
    if (expandedLength > maxBytes) return [];
    const markers: { index: number; ms: number }[] = [];
    let removed = 0;
    const raw = line.slice(start).replace(/<(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?>/g,
      (tag, minutes, seconds, fraction, index) => {
        if (includeWordTimes) markers.push({ index: index - removed, ms: milliseconds(minutes, seconds, fraction) });
        removed += tag.length;
        return '';
      });
    const text = raw.trim();
    const leading = raw.length - raw.trimStart().length;
    for (const ms of times) {
      const cue: LyricLine = { time: Math.max(0, ms - offset) / 1000, text };
      // A repeated stamp reuses the word offsets relative to the first stamp.
      if (markers.length) cue.wordTimes = markers.map(marker => ({
        index: Math.max(0, marker.index - leading),
        time: Math.max(0, marker.ms + ms - times[0] - offset) / 1000,
      }));
      lines.push(cue);
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

export function activeLine(lines: LyricLine[], seconds: number): number {
  let low = 0, high = lines.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    // Reversing the capture and lyric offsets can put a seek a fraction
    // of a microsecond before the exact millisecond cue.
    if (lines[mid].time <= seconds + 1e-7) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

export function validLyrics(value: unknown): value is Lyrics {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (Object.keys(value).some(key => !['lrc', 'source', 'id', 'offsetMs'].includes(key))) return false;
  const { lrc, source, id, offsetMs } = value as Partial<Lyrics>;
  return (source === 'local' || source === 'lrclib')
    && (id === undefined ? source === 'local' : Number.isSafeInteger(id) && id > 0)
    && (offsetMs === undefined || Number.isInteger(offsetMs) && Math.abs(offsetMs) <= 30000)
    && typeof lrc === 'string' && parseLrc(lrc).some(line => line.text);
}

function words(text: string) {
  return text.normalize('NFKD').toLowerCase().replace(/[\p{M}'’]/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Remove only mastering credits. Dates, venues, mixes and performance variants are significant.
function titleKey(title: string) {
  return words(title).replace(/ (?:\d{4} )?remaster(?:ed)?(?: version)?(?: \d{4})?$/, '')
    .replace(/\blive (?:at|from|in) /, 'live ');
}

function artists(artist: string) {
  return artist.split(/[,;]|\s+(?:feat(?:uring)?\.?|ft\.?)\s+/i).map(words).filter(Boolean);
}

function select(records: unknown[], title: string, artist: string, duration: number) {
  const target = titleKey(title);
  const credits = artists(artist);
  let best: Lyrics | null = null;
  let bestScore = Infinity;
  for (const row of records) {
    if (!row || typeof row !== 'object') continue;
    const { id, trackName, artistName, duration: seconds, syncedLyrics, instrumental } = row as Record<string, unknown>;
    if (instrumental || typeof trackName !== 'string' || typeof artistName !== 'string'
      || typeof seconds !== 'number' || seconds <= 0 || !Number.isFinite(seconds) || titleKey(trackName) !== target) continue;
    const difference = Math.abs(duration - seconds);
    const names = artists(artistName);
    const fullCredit = names.join(' ') === credits.join(' ');
    const leadOnly = names[0]?.replace(/^the /, '') === credits[0]?.replace(/^the /, '') && (names.length === 1 || credits.length === 1);
    if (difference > 2 || (!fullCredit && !leadOnly)) continue;
    const score = difference + (fullCredit ? 0 : 3) + (words(trackName) === words(title) ? 0 : 3);
    const lyrics = { source: 'lrclib', id, lrc: syncedLyrics };
    if (score < bestScore && validLyrics(lyrics)) {
      best = lyrics;
      bestScore = score;
    }
  }
  return best;
}

// Share one serial queue across imports and catalog jobs in this page. A service
// cooldown fails fast so even a long Retry-After never holds up audio preparation.
let queue = Promise.resolve();
let nextRequest = 0;
let retryAt = 0;
export function lyricsCoolingDown() { return Date.now() < retryAt; }

function request(endpoint: 'get' | 'search', params: Record<string, string>, signal?: AbortSignal) {
  const result = queue.then(async (): Promise<unknown[]> => {
    signal?.throwIfAborted();
    if (lyricsCoolingDown()) throw new Error('LRCLIB is busy. Try again later.');
    const delay = nextRequest - Date.now();
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, Math.min(delay, 700)));
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(8000);
    const response = await fetch(`https://lrclib.net/api/${endpoint}?${new URLSearchParams(params)}`, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'Lrclib-Client': 'ktv420 v7 (https://ktv420.web.app)' },
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    });
    if (response.status === 404) return [];
    if (!response.ok) {
      const retry = response.headers.get('Retry-After');
      if (retry || response.status === 429) {
        const ms = retry && /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry ?? '') - Date.now();
        retryAt = Date.now() + (Number.isFinite(ms) ? Math.max(0, ms) : 60000) * (1 + Math.random() * 0.2);
      }
      throw new Error(`LRCLIB returned HTTP ${response.status}`);
    }
    if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Unexpected LRCLIB response');
    const body: unknown = await response.json();
    if (endpoint === 'get' && body && typeof body === 'object' && !Array.isArray(body)) return [body];
    if (endpoint === 'search' && Array.isArray(body)) return body.slice(0, 20);
    throw new Error('Unexpected LRCLIB response');
  }).finally(() => { nextRequest = Date.now() + 700; });
  queue = result.then(() => {}, () => {});
  return result;
}

export async function fetchLyrics(track: { title: string; artist: string; frames: number; sampleRate: number },
  signal?: AbortSignal): Promise<Lyrics | null> {
  const title = track.title.trim(), artist = track.artist.trim();
  const seconds = track.frames / track.sampleRate;
  const duration = Math.round(seconds);
  const key = titleKey(title), [lead] = artists(artist);
  if (!key || !lead || !Number.isFinite(seconds) || duration < 1 || duration > 3600) return null;

  const match = (rows: unknown[]) => select(rows, title, artist, seconds);
  const exact = match(await request('get', { track_name: title, artist_name: artist, duration: String(duration) }, signal));
  if (exact) return exact;
  const found = match(await request('search', { track_name: key, artist_name: lead }, signal));
  if (found) return found;
  // Broaden the query for long live titles, but still validate the full recording above.
  const base = key.split(' live ')[0];
  return match(await request('search', { q: `${base} ${lead.replace(/^the /, '')}` }, signal));
}
