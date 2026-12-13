import { AMPLITUDE_WINDOW_SECONDS } from './types';

export type YieldToPlayer = () => Promise<void>;

// All decoders share a time budget. Never wait on an animation frame here:
// the next song must still start when the tab goes into the background.
export function playbackBudget(cancelled: () => boolean): YieldToPlayer {
  let deadline = performance.now() + 5;
  return async () => {
    if (cancelled()) throw new DOMException('Playback cancelled', 'AbortError');
    if (performance.now() < deadline || document.hidden) return;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (cancelled()) throw new DOMException('Playback cancelled', 'AbortError');
    if (performance.now() >= deadline) deadline = performance.now() + 5;
  };
}

export async function prepareStem(buffer: AudioBuffer, gain = 1, yieldToPlayer?: YieldToPlayer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const windowSize = Math.max(1, Math.floor(buffer.sampleRate * AMPLITUDE_WINDOW_SECONDS));
  const envelope: number[] = [];
  for (let start = 0; start < buffer.length; start += windowSize) {
    const end = Math.min(start + windowSize, buffer.length);
    let sum = 0;
    for (const samples of channels) {
      if (gain && gain !== 1) {
        for (let i = start; i < end; i++) samples[i] /= gain;
      }
      for (let i = start; i < end; i++) sum += samples[i] * samples[i];
    }
    envelope.push(Math.sqrt(sum / ((end - start) * channels.length)));
    if (yieldToPlayer && envelope.length % 128 === 0) await yieldToPlayer();
  }
  return envelope;
}

export async function copyStemChannels(buffers: AudioBuffer[], yieldToPlayer?: YieldToPlayer) {
  const channels: Float32Array<ArrayBuffer>[] = [];
  for (const buffer of buffers) {
    for (const side of [0, Math.min(1, buffer.numberOfChannels - 1)]) {
      const source = buffer.getChannelData(side);
      channels.push(source.slice());
      if (yieldToPlayer) await yieldToPlayer();
    }
  }
  return channels;
}
