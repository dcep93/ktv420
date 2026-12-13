import { estimateTuning, HarmonicSpectrum, pitchClasses, type SpectrumFrame } from './spectrum';

export type ChordSnapshot = { time: number; chord: string; confidence: number };
const notes = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const templates = [
  { suffix: '', intervals: [0, 4, 7] }, { suffix: 'm', intervals: [0, 3, 7] },
  { suffix: '7', intervals: [0, 4, 7, 10] }, { suffix: 'maj7', intervals: [0, 4, 7, 11] },
  { suffix: 'm7', intervals: [0, 3, 7, 10] }, { suffix: 'add9', intervals: [0, 2, 4, 7] },
  { suffix: 'm(add9)', intervals: [0, 2, 3, 7] }, { suffix: 'maj9', intervals: [0, 2, 4, 7, 11] },
  { suffix: 'm9', intervals: [0, 2, 3, 7, 10] }, { suffix: '9', intervals: [0, 2, 4, 7, 10] },
  { suffix: 'sus2', intervals: [0, 2, 7] }, { suffix: 'sus4', intervals: [0, 5, 7] },
  { suffix: '5', intervals: [0, 7] }, { suffix: 'dim', intervals: [0, 3, 6] },
  { suffix: 'aug', intervals: [0, 4, 8] },
];
const voicings = notes.map((name, root) => templates.map(({ suffix, intervals }) => ({
  chord: name + suffix,
  tones: intervals.map(interval => (root + interval) % 12),
})));
const tonesByChord = new Map(voicings.flat().map(({ chord, tones }) => [chord, tones]));
const unclear = (time: number): ChordSnapshot => ({ time, chord: 'Unclear', confidence: 0 });

export type ChordEvidence = { time: number; pitches: ReturnType<typeof pitchClasses> | null };

export function chordEvidence(frame: SpectrumFrame, tuning: number, time: number): ChordEvidence {
  if (frame.rms < 1e-4 || frame.flatness > .45) return { time, pitches: null };
  const pitches = pitchClasses(frame, tuning);
  if (pitches.chroma.filter(v => v > .12).length < 2) return { time, pitches: null };
  return { time, pitches };
}

function classifyChord(frames: ChordEvidence[], index: number): ChordSnapshot {
  const { time, pitches } = frames[index];
  if (!pitches) return unclear(time);
  // Give sustained notes more weight than passing melody. Stop at rests and
  // isolated notes so neither side of a gap supplies the other's harmony.
  const chroma = pitches.chroma.map(v => 3 * v);
  let weight = 3;
  for (const direction of [-1, 1]) {
    for (let offset = 1; offset <= 2; offset++) {
      const neighbor = frames[index + direction * offset]?.pitches;
      if (!neighbor) break;
      for (let i = 0; i < 12; i++) chroma[i] += neighbor.chroma[i] * (3 - offset);
      weight += 3 - offset;
    }
  }
  // Reduce the shared background in dense mixes before comparing templates.
  const floor = chroma.slice().sort()[5];
  const total = chroma.reduce((sum, v) => sum + v, 0);
  for (let i = 0; i < 12; i++) chroma[i] = Math.sqrt(Math.max(0, chroma[i] - floor) / weight);
  const { bass } = pitches;
  const norm = Math.hypot(...chroma), bassTotal = bass.reduce((a, b) => a + b, 0);
  if (norm < .7) return unclear(time);

  // A clean voicing can support a quiet ninth. In a dense mix, prefer a
  // simpler reading unless the extra notes are particularly distinct.
  const backgroundShare = 12 * floor / total;
  const extensionCost = .055 + .05 * Math.min(1, backgroundShare * 3);
  let best = { root: -1, chord: 'Unclear', score: 0, coverage: 0, cosine: 0 }, runner = 0;
  for (let root = 0; root < 12; root++) {
    const bassSupport = bassTotal ? bass[root] / bassTotal : 0;
    const minor = chroma[(root + 3) % 12], major = chroma[(root + 4) % 12];
    if (Math.min(minor, major) > .45) continue;
    for (const { chord, tones } of voicings[root]) {
      if (tones.length === 2 && (Math.max(minor, major) > .31 || (bassTotal && bassSupport < .2))) continue;
      const values = tones.map(note => chroma[note]);
      if (values.some(v => v < (tones.length === 2 ? .48 : .31))) continue;
      // A passing note or a window straddling two triads can mimic a seventh.
      // Only name extensions when the whole voicing persists on both sides.
      if (tones.length > 3 && tones.some(note => {
        return pitches.chroma[note] < .15 ||
          (index > 0 && (frames[index - 1].pitches?.chroma[note] ?? 0) < .15) ||
          (index + 1 < frames.length && (frames[index + 1].pitches?.chroma[note] ?? 0) < .15);
      })) continue;
      const energy = values.reduce((sum, v) => sum + v * v, 0);
      if ((energy * weight + tones.length * floor) / total < .5) continue;
      const coverage = energy / (norm * norm);
      const cosine = values.reduce((a, b) => a + b, 0) / (norm * Math.sqrt(values.length));
      const score = .75 * cosine + .25 * coverage - Math.max(0, values.length - 3) * extensionCost + bassSupport * .14;
      // Competing extensions of the same root need not erase a clear root.
      if (score > best.score) {
        if (root !== best.root) runner = best.score;
        best = { root, chord, score, coverage, cosine };
      } else if (root !== best.root) runner = Math.max(runner, score);
    }
  }
  if (best.coverage < .65 || best.cosine < .77) return unclear(time);
  const margin = best.score - runner;
  if (margin < .022) return unclear(time);
  // Relative evidence, not a probability of correctness.
  const confidence = Math.min(1, best.cosine * .55 + best.coverage * .25 + Math.min(1, margin / .12) * .2);
  return { time, chord: best.chord, confidence };
}

export function chordTimeline(frames: ChordEvidence[]): ChordSnapshot[] {
  return smoothTimeline(frames.map((_, i) => classifyChord(frames, i)), frames);
}

// A window centered on a change may contain both voicings. Only let a
// neighboring chord claim it when all its tones are audible at the boundary.
function support(chord: string, chroma: Float64Array): number {
  const tones = tonesByChord.get(chord);
  if (!tones || tones.some(note => chroma[note] < .15)) return 0;
  return tones.reduce((sum, note) => sum + chroma[note], 0) / chroma.reduce((a, b) => a + b, 0);
}

/** Suppress isolated flickers without filling rests or single-note passages. */
export function smoothTimeline(frames: ChordSnapshot[], evidence?: ChordEvidence[]): ChordSnapshot[] {
  const result: ChordSnapshot[] = [];
  for (let i = 0; i < frames.length; i++) {
    let frame = frames[i];
    const before = frames[i - 1], after = frames[i + 1];
    if (before && after && before.chord !== frame.chord && after.chord !== frame.chord) {
      const pitches = evidence?.[i]?.pitches;
      const left = frames[i - 2]?.chord === before.chord ? before : undefined;
      const right = frames[i + 2]?.chord === after.chord ? after : undefined;
      if (frame.chord === 'Unclear') {
        if (pitches && left?.confidence && right?.confidence) {
          const a = support(left.chord, pitches.chroma), b = support(right.chord, pitches.chroma);
          if (Math.max(a, b) >= .5) frame = { ...(a > b ? left : right), time: frame.time };
        }
      } else {
        const neighbor = left && (!right || left.confidence > right.confidence) ? left : right;
        frame = neighbor ? { ...neighbor, time: frame.time } : unclear(frame.time);
      }
    }
    // A centered estimate represents the nearest hop on either side.
    if (!result.length || result[result.length - 1].chord !== frame.chord) {
      result.push(i ? { ...frame, time: (frames[i - 1].time + frame.time) / 2 } : frame);
    }
  }
  return result;
}

export type AudioSamples = { sampleRate: number; length: number; numberOfChannels: number; getChannelData(channel: number): Float32Array };
export function centeredWindow(buffer: AudioSamples, center: number, size: number, bass?: AudioSamples): Float32Array[] {
  const start = Math.round(center) - Math.floor(size / 2), first = Math.max(0, start), last = Math.min(buffer.length, start + size);
  return Array.from({ length: Math.max(buffer.numberOfChannels, bass?.numberOfChannels ?? 0) }, (_, channel) => {
    const samples = new Float32Array(size);
    if (last > first) samples.set(buffer.getChannelData(channel % buffer.numberOfChannels).subarray(first, last), first - start);
    if (bass) {
      // Keep the root audible without letting a strong low note bury the third.
      const low = bass.getChannelData(channel % bass.numberOfChannels);
      const end = Math.min(low.length, last);
      for (let i = first; i < end; i++) samples[i - start] += .35 * low[i];
    }
    return samples;
  });
}
export function tuningCenters(length: number): number[] { return Array.from({ length: 12 }, (_, i) => Math.round(length * (i + .5) / 12)); }

/** Reference path for signal tests; production invokes the same DSP inside a worker. */
export function analyzeChordSamples(buffer: AudioSamples, bass?: AudioSamples): ChordSnapshot[] {
  const spectrum = new HarmonicSpectrum(buffer.sampleRate);
  const tuning = estimateTuning(tuningCenters(buffer.length).map(center => spectrum.analyze(centeredWindow(buffer, center, spectrum.size, bass))));
  const frames: ChordEvidence[] = [], hop = Math.round(buffer.sampleRate * .2);
  for (let center = 0; center < buffer.length; center += hop) {
    const window = centeredWindow(buffer, center, spectrum.size, bass);
    frames.push(chordEvidence(spectrum.analyze(window), tuning, center / buffer.sampleRate));
  }
  return chordTimeline(frames);
}
