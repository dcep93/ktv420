import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePitchChunk, PITCH_STEP } from '../stems/player/visuals/pitchTimeline';
import { ribbonX } from '../stems/player/visuals/ribbonTimeline';
const rate = 48000;
const at = (seconds: number) => Math.round(seconds / PITCH_STEP);
function melody(seconds = 3) {
  let phase = 0;
  return Float32Array.from({ length: rate * seconds }, (_, i) => {
    const time = i / rate,
      hz = time < 1 ? 55 : time < 2 ? 55 * 2 ** (2 / 12) : 110;
    phase += (2 * Math.PI * hz) / rate;
    return time >= 1.5 && time < 1.8 ? 0 : 0.08 * (Math.sin(phase) + 0.5 * Math.sin(2 * phase));
  });
}
function analyze(
  channels: Float32Array[],
  first = 0,
  count = Math.ceil(channels[0].length / rate / PITCH_STEP),
  startFrame = 0,
) {
  return analyzePitchChunk({ channels, sampleRate: rate, first, count, startFrame });
}
test('preloaded source timeline has future notes and centered silence without live playback', () => {
  const result = analyze([melody()]);
  assert.equal(ribbonX(100, 5, 1000), 250);
  assert.ok(Math.abs(result.pitches[at(0.5)] - Math.log2(55)) < 0.02);
  assert.ok(
    Math.abs(result.pitches[at(1.05)] - Math.log2(55 * 2 ** (2 / 12))) < 0.02,
    'melodic step appears by 50ms after onset',
  );
  assert.ok(Math.abs(result.pitches[at(2.05)] - Math.log2(110)) < 0.02, 'octave leap has no causal smoothing lag');
  assert.equal(result.levels[at(1.55)], 0);
  assert.equal(result.levels[at(1.75)], 0);
  assert.ok(result.levels[at(1.85)] > 0.01, 'new phrase returns promptly');
});
test('stereo anti-phase does not erase the melody', () => {
  const data = melody();
  const mono = analyze([data]),
    stereo = analyze([data, data.map((x) => -x)]);
  assert.deepEqual(stereo.pitches, mono.pitches);
  assert.deepEqual(stereo.levels, mono.levels);
});
test('independent chunks agree exactly across their boundaries', () => {
  const data = melody(),
    all = analyze([data]);
  const first = 20,
    count = 20,
    startFrame = Math.floor((first * PITCH_STEP - 0.4) * rate);
  const part = analyze(
    [data.slice(startFrame, Math.ceil(((first + count) * PITCH_STEP + 0.4) * rate))],
    first,
    count,
    startFrame,
  );
  assert.deepEqual(part.pitches, all.pitches.slice(first, first + count));
  assert.deepEqual(part.levels, all.levels.slice(first, first + count));
  assert.deepEqual(part.hues, all.hues.slice(first, first + count));
});
test('silence stays empty, quiet notes stay measurable, and source analysis is deterministic', () => {
  const silent = analyze([new Float32Array(rate)]);
  assert.ok(silent.pitches.every(Number.isNaN));
  assert.ok(silent.levels.every((x) => x === 0));
  const data = melody(),
    quiet = analyze([data.map((x) => x / 4)]),
    loud = analyze([data]);
  assert.ok(Math.abs(quiet.pitches[at(0.5)] - loud.pitches[at(0.5)]) < 0.001);
  assert.ok(quiet.hues[at(0.5)] < quiet.hues[at(2.25)], 'colors distinguish lower and higher spectra');
});

test('low notes bordering rests do not spike into a noisy high register', () => {
  const samples = Float32Array.from({ length: rate * 3 }, (_, i) => {
    const time = i / rate,
      within = time % 0.6;
    if (Math.floor(time / 0.6) % 2 === 1 && within > 0.36) return 0;
    const edge = Math.min(1, within / 0.012, (0.6 - within) / 0.012);
    return 0.04 * edge * Math.sin(2 * Math.PI * 55 * time);
  });
  const result = analyze([samples]);
  for (let i = 0; i < result.pitches.length; i++)
    if (result.levels[i] > 0.004)
      assert.ok(Math.abs(result.pitches[i] - Math.log2(55)) < 0.15, `spike at ${i * PITCH_STEP}s`);
});

test('broadband sound keeps its level without drawing a false pitch or borrowing across a rest', () => {
  let seed = 52;
  const input = Float32Array.from({ length: rate * 2 }, (_, i) => {
    const t = i / rate;
    if (t < 0.5 || t > 1.5) return 0.09 * Math.sin(2 * Math.PI * 220 * t);
    if (t < 0.6 || t > 1.4) return 0;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return 0.2 * (seed / 2 ** 32 - 0.5);
  });
  const { pitches, levels } = analyze([input]);
  assert.ok(levels[at(1.0)] > 0.03);
  assert.ok(pitches.slice(at(0.55), at(1.5)).every(Number.isNaN));
  assert.ok(Math.abs(2 ** pitches[at(0.35)] - 220) < 1);
  assert.ok(Math.abs(2 ** pitches[at(1.7)] - 220) < 1);
});

test('a quiet 50ms break between equal tones stays silent', () => {
  const data = Float32Array.from({ length: rate }, (_, i) =>
    Math.abs(i / rate - 0.5) < 0.025 ? 0 : 0.08 * Math.sin((2 * Math.PI * 110 * i) / rate),
  );
  const { pitches, levels } = analyze([data]);
  assert.equal(levels[at(0.5)], 0);
  assert.ok(Number.isNaN(pitches[at(0.5)]));
  assert.ok(Math.abs(2 ** pitches[at(0.45)] - 110) < 1 && Math.abs(2 ** pitches[at(0.55)] - 110) < 1);
});

test('an isolated treble tick over a sustained low tone does not invent a kick or a crash', () => {
  const source = Float32Array.from({ length: rate }, (_, i) => {
    const t = i / rate;
    return (
      0.08 * Math.sin(2 * Math.PI * 75 * t) +
      (Math.abs(t - 0.525) < 0.004 ? 0.19 * Math.sin(2 * Math.PI * 7200 * t) : 0)
    );
  });
  const { drums, pitches } = analyzePitchChunk({
    channels: [source],
    sampleRate: rate,
    first: 0,
    startFrame: 0,
    count: at(1),
    role: 'drums',
  });
  const [low, , high, tails] = drums!;
  assert.ok(high[at(0.525)] > 0.01);
  assert.equal(low[at(0.525)], 0);
  assert.ok(tails.every((x) => !x));
  assert.ok(pitches.every(Number.isNaN));
});

test('a crash rings over two distinct kicks even on opposite stereo channels and across a chunk seam', () => {
  const channels = [0, 1].map((channel) =>
    Float32Array.from({ length: rate * 2 }, (_, i) => {
      const t = i / rate - 1;
      if (t < 0) return 0;
      if (channel) return 0.045 * Math.sin(t * 2 * Math.PI * 7400) * Math.exp(-t * 4);
      const beat = t < 0.275 ? t : t - 0.275;
      return 0.32 * Math.sin(beat * 2 * Math.PI * 68) * Math.exp(-beat * 14);
    }),
  );
  const input = { channels, sampleRate: rate, first: 0, startFrame: 0, count: at(2), role: 'drums' as const };
  const hits = analyzePitchChunk(input).drums!;
  const [low, , high, tails] = hits;
  const times = (row: Float32Array) => Array.from(row).flatMap((v, i) => (v ? [i] : []));
  assert.equal(times(low).length, 2);
  assert.equal(times(high).length, 1);
  assert.equal(times(tails).length, 1);
  assert.ok(tails[times(high)[0]] >= 7);
  for (const [i, t] of [1, 1.275].entries()) assert.ok(Math.abs(times(low)[i] - at(t)) <= 1);
  for (const first of [0, at(1)]) {
    const startFrame = Math.max(0, first * rate * PITCH_STEP - 0.4 * rate);
    const chunk = analyzePitchChunk({
      ...input,
      channels: channels.map((row) => row.slice(startFrame, (first * PITCH_STEP + 1.4) * rate)),
      first,
      startFrame,
      count: at(1),
    });
    assert.deepEqual(
      chunk.drums,
      hits.map((row) => row.slice(first, first + at(1))),
    );
  }
});

test('Other retains a quieter hard-panned note when the louder channel switches', () => {
  const channels = [261.63, 392].map((hz, side) =>
    Float32Array.from({ length: rate }, (_, i) => {
      const amplitude = Math.floor((i / rate) * 8) % 2 === side ? 0.14 : 0.043;
      return amplitude * Math.sin((2 * Math.PI * i * hz) / rate);
    }),
  );
  const { pitches, harmony } = analyzePitchChunk({
    channels,
    sampleRate: rate,
    first: 0,
    startFrame: 0,
    count: at(1),
    role: 'other',
  });
  for (let i = 4; i < at(1) - 4; i++) {
    const tones = [pitches, ...harmony!].map((line) => 2 ** line[i]);
    for (const hz of [261.63, 392]) assert.ok(tones.some((t) => Math.abs(t - hz) < 2));
  }
});

test('a brief dominant overtone leaves the sung fundamental in place', () => {
  const source = Float32Array.from({ length: rate }, (_, i) => {
    const angle = (i * 2 * Math.PI * 220) / rate;
    return 0.1 * (Math.sin(angle) * 0.16 + Math.sin(2 * angle));
  });
  const { pitches } = analyzePitchChunk({
    channels: [source],
    sampleRate: rate,
    first: 0,
    startFrame: 0,
    count: at(1),
    role: 'vocals',
  });
  assert.ok(Math.abs(2 ** pitches[at(0.5)] - 220) < 2);
});

test('Other resolves a major triad without stacking a single note’s overtones', () => {
  const check = (notes: number[]) => {
    const source = Float32Array.from({ length: rate }, (_, i) =>
      notes.reduce((s, hz) => s + 0.07 * Math.sin((2 * Math.PI * hz * i) / rate), 0),
    );
    const data = analyzePitchChunk({
      channels: [source],
      sampleRate: rate,
      startFrame: 0,
      first: 0,
      count: at(1),
      role: 'other',
    });
    return [data.pitches, ...data.harmony!]
      .map((row) => 2 ** row[at(0.5)])
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
  };
  const triad = [261.63, 329.63, 392];
  const detected = check(triad);
  assert.equal(detected.length, 3);
  triad.forEach((hz, i) => assert.ok(Math.abs(detected[i] - hz) < 1));
  assert.equal(check([220, 440, 660]).length, 1);
});

test('vocals preserve real octave changes, vibrato and rests despite a strong second harmonic', () => {
  let phase = 0;
  const melody = Float32Array.from({ length: rate * 2 }, (_, i) => {
    const t = i / rate,
      f = (t < 1 ? 220 : 440) * 2 ** (0.03 * Math.sin(t * 2 * Math.PI * 5));
    phase += (f * 2 * Math.PI) / rate;
    return t > 1.8 ? 0 : 0.11 * (0.53 * Math.sin(phase) + Math.sin(phase * 2) + 0.3 * Math.sin(phase * 3));
  });
  const { pitches } = analyzePitchChunk({
    channels: [melody],
    sampleRate: rate,
    startFrame: 0,
    first: 0,
    count: at(2),
    role: 'vocals',
  });
  for (const t of [0.25, 0.35, 0.5, 0.95, 1.05, 1.25, 1.35]) {
    const target = Math.log2(t < 1 ? 220 : 440) + 0.03 * Math.sin(t * 2 * Math.PI * 5);
    assert.ok(Math.abs(pitches[at(t)] - target) < 0.015, t + 's');
  }
  assert.ok(Number.isNaN(pitches[at(1.9)]));
});

test('stem-specific pitch layers stay aligned across worker chunks at 44.1 kHz', () => {
  const sampleRate = 44100;
  const samples = Float32Array.from({ length: 2 * sampleRate }, (_, i) => {
    const t = i / sampleRate;
    return (
      0.08 * Math.sin(t * 2 * Math.PI * 220) +
      0.06 * Math.sin(t * 2 * Math.PI * 330) +
      0.03 * Math.sin(t * 2 * Math.PI * 5100)
    );
  });
  const first = at(1),
    count = at(0.5),
    startFrame = Math.floor(0.6 * sampleRate);
  assert.equal(ribbonX(first, 1, 1000, PITCH_STEP), 250);
  for (const role of ['vocals', 'other', 'drums'] as const) {
    const whole = analyzePitchChunk({ role, channels: [samples], sampleRate, first: 0, startFrame: 0, count: at(2) });
    const part = analyzePitchChunk({
      role,
      channels: [samples.slice(startFrame)],
      sampleRate,
      first,
      startFrame,
      count,
    });
    assert.deepEqual(part.pitches, whole.pitches.slice(first, first + count));
    for (const key of ['harmony', 'drums'] as const)
      assert.deepEqual(
        part[key],
        whole[key]?.map((row) => row.slice(first, first + count)),
      );
  }
});

test('a chord voice can disappear under louder notes for two frames, never across a rest', async () => {
  const { sustainedTones } = await import('../stems/player/visuals/pitchSpectrum');
  const frames = Array.from({ length: 16 }, (_, i) => (i === 7 || i === 8 ? [8] : [8, 9]));
  const levels = new Float32Array(16).fill(0.1);
  for (const i of [7, 8]) assert.deepEqual(sustainedTones(frames, levels, i), [8, 9]);
  levels[8] = 0;
  assert.deepEqual(sustainedTones(frames, levels, 7), [8]);
  assert.deepEqual(sustainedTones(frames, levels, 8), []);
});
