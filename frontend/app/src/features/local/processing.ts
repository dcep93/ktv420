import { captureLyrics } from './lyricStorage';
import { queueTrackHarmony } from './harmonyPreparation';
import { analyzeInWorker } from '../stems/player/effects/musicClient';
import { sampleMusic } from '../stems/player/effects/songAnalysis';
import { encodeMp3InWorker } from './audio/mp3Client';
import { decodeWavInWorker } from './audio/decodeClient';
import { getInput, saveMp3, setTrackStatus } from './libraryClient';
import type { StereoAudio } from './audio/types';
import type { ProgressCallback, SeparationResult } from './inference/types';

type Separator = { separateStereo(audio: StereoAudio, progress?: ProgressCallback): Promise<SeparationResult> };
type ProcessingStorage = {
  getInput: typeof getInput;
  saveMp3: typeof saveMp3;
  setTrackStatus: typeof setTrackStatus;
  captureLyrics?: typeof captureLyrics;
  queueTrackHarmony?: typeof queueTrackHarmony;
};
const defaultStorage = { getInput, saveMp3, setTrackStatus, captureLyrics, queueTrackHarmony };
/** A commit is the point of no return: cancellation must never downgrade completed stems. */
export async function processLocalTrack(id: string, separator: Separator,
  cancelled: () => boolean, onProgress: ProgressCallback,
  storage: ProcessingStorage = defaultStorage, encode = encodeMp3InWorker): Promise<void> {
  let committed = false;
  try {
    await storage.setTrackStatus(id, 'processing');
    if (cancelled()) return;
    const input = await storage.getInput(id);
    if (cancelled()) return;
    onProgress({ phase: 'loading', fraction: 0, message: 'Reading recording into memory…' });
    const lyrics = storage.captureLyrics?.(id).catch(() => undefined);
    const bytes = await input.arrayBuffer();
    if (cancelled()) return;
    onProgress({ phase: 'loading', fraction: 0, message: 'Decoding recorded audio…' });
    const original = await decodeWavInWorker(bytes, cancelled);
    const result = await separator.separateStereo(original, onProgress);
    if (cancelled()) return;
    // Sample before the encoder transfers ownership of the PCM. Analysis runs
    // alongside encoding and can be retried on playback if the worker fails.
    const { drums, other, bass } = result;
    const scan = analyzeInWorker(sampleMusic(drums.sampleRate, [drums.left, drums.right],
      [other.left, other.right, bass.left, bass.right])).catch(() => undefined);
    const encoded = await encode(original, result, cancelled, onProgress);
    const [music, timed] = await Promise.all([scan, lyrics]);
    if (cancelled()) return;
    await storage.saveMp3(id, encoded.files, { ...result.metadata, music }, encoded.encoding, timed);
    committed = true;
    storage.queueTrackHarmony?.(id);
  } catch (error) {
    if (!cancelled()) {
      await storage.setTrackStatus(id, 'error', error instanceof Error ? error.message : String(error));
      throw error;
    }
  } finally {
    if (cancelled() && !committed) await storage.setTrackStatus(id, 'captured');
  }
}
