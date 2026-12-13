import { estimateScale, type PitchScale } from './pitchScale';
import { analyzePitchChunk } from './pitchTimeline';
import type { PitchChunkInput, PitchSamples } from './pitchTimeline';
export type PitchRequest = PitchChunkInput & { id: string; survey?: Float32Array };
export type PitchResponse = { id: string; first: number } & (
  | { samples: PitchSamples; scale?: PitchScale }
  | { error: string }
);
self.onmessage = ({ data }: MessageEvent<PitchRequest>) => {
  try {
    const samples = analyzePitchChunk(data);
    const scale = data.survey ? estimateScale(data.survey, data.sampleRate, data.role) : undefined;
    self.postMessage(
      { id: data.id, first: data.first, samples, scale },
      {
        transfer: [
          samples.pitches.buffer,
          samples.levels.buffer,
          samples.hues.buffer,
          ...(samples.drums ?? samples.harmony ?? []).map((layer) => layer.buffer),
        ],
      },
    );
  } catch (reason) {
    self.postMessage({ id: data.id, first: data.first, error: String(reason) });
  }
};
