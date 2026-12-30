import { transaction } from '../../../local/library';
import { melodyStep } from './leadFilter';

function scan(buffer: AudioBuffer, count: number, signal: AbortSignal) {
  return new Promise<Float32Array>((resolve, reject) => {
    const worker = new Worker(new URL('./leadWorker.ts', import.meta.url), {type:'module'});
    const result = new Float32Array(count);
    const rate = buffer.sampleRate;
    let first = 0;
    let timeout: ReturnType<typeof setTimeout>;
    const stop = () => {
      clearTimeout(timeout);
      worker.terminate();
      signal.removeEventListener('abort', fail);
    };
    const fail = () => { stop(); reject(signal.reason ?? new Error('Melody analysis failed.')); };
    signal.addEventListener('abort', fail, {once:true});
    worker.onerror = worker.onmessageerror = fail;
    function next() {
      try {
        clearTimeout(timeout);
        timeout = setTimeout(fail, 30000);
        const length = Math.min(count - first, 1000);
        const start = Math.max(0, Math.floor((first * melodyStep - .05) * rate));
        const end = Math.ceil(((first+length) * melodyStep + .05) * rate);
        const channels = Array.from({ length: Math.min(buffer.numberOfChannels, 2) },
          (_, i) => buffer.getChannelData(i).slice(start, end));
        worker.postMessage({ channels, rate, first, count: length, start }, channels.map(c => c.buffer));
      } catch { fail(); }
    }
    worker.onmessage = ({data}) => {
      if (!(data instanceof Float32Array) || data.length !== Math.min(count-first,1000)) return fail();
      result.set(data, first);
      first += data.length;
      if (first < count) next();
      else { stop(); resolve(result); }
    };
    next();
  });
}

export async function melodyForStem(id: string, blob: Blob, buffer: AudioBuffer, signal: AbortSignal) {
  signal.throwIfAborted();
  const count = Math.ceil(buffer.duration / melodyStep);
  // Fingerprint the exact compressed stem, including replacements under the same song ID.
  const digest = globalThis.crypto?.subtle && await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const key = digest && ['lead-v1', id, digest];
  signal.throwIfAborted();
  if (key) {
    const saved = await transaction<unknown>(['settings'],'readonly',(tx,done)=>{
      const read = tx.objectStore('settings').get(key);
      read.onsuccess = () => done(read.result);
    }).catch(() => null);
    signal.throwIfAborted();
    if (saved instanceof Float32Array && saved.length === count &&
        saved.every(hz => hz === 0 || (hz >= 60 && hz < 1200))) return saved;
  }
  const map = await scan(buffer, count, signal);
  // Ignore one-frame pitch jumps or dropouts between two agreeing frames.
  // Do this after joining chunks to avoid seams every ten seconds.
  for (let i = 1; i + 1 < map.length; i++) {
    const a = map[i-1], b = map[i+1];
    if (a && Math.abs(a-b) < a*.04 && Math.abs(a-map[i]) > a*.1) map[i] = (a+b)/2;
  }
  signal.throwIfAborted();
  if (key) await transaction(['settings'],'readwrite',tx => {
    tx.objectStore('settings').put(map,key);
  }).catch(() => {});
  signal.throwIfAborted();
  return map;
}
