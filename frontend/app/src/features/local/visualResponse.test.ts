import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destination, destinations } from '../stems/player/visuals/cinema/destinations';
import { isCombinedVisualizer } from '../stems/player/visuals/combinedVisualizers';
import { calibrateVisuals, stereoEnvelopeAt, visualRms } from '../stems/player/visuals/analysis';
import { inkPosition } from '../stems/player/visuals/inkTank';
import { supportsVisualizer, visualizerOptions } from '../stems/player/visualizerOptions';
import { createMusicalMotion, updateMusicalMotion } from '../stems/player/visuals/musicalMotion';

test('visual calibration ignores rests and rare peaks while retaining source dynamics', () => {
  const a = {} as AnalyserNode;
  assert.equal(calibrateVisuals(a, []), 1);
  assert.equal(calibrateVisuals(a, Array(90).fill(0.003)), 3.5);
  assert.equal(calibrateVisuals(a, Array(90).fill(0.42)), 0.85);
  const typical = Array(100).fill(0.09);
  const gain = calibrateVisuals(a, typical);
  assert.ok(Math.abs(gain - 2) < 0.02);
  assert.equal(calibrateVisuals(a, [...typical, 1, ...Array(1000).fill(0)]), gain);
  assert.equal(visualRms(a, new Float32Array([0.0003])), 0);
  const value = (r: number) => visualRms(a, new Float32Array([r, -r]));
  assert.equal(value(0.045), value(0.09) / 2);
  assert.ok(Math.abs(value(0.09) - 0.18) < 0.003);
});

test('a quiet bass recording reaches the same visual range as a louder vocal and falls silent', () => {
  const make = (name: string, level: number) => {
    const analyser = {
      fftSize: 128,
      getFloatTimeDomainData: (a: Float32Array) => a.fill(level),
    } as unknown as AnalyserNode;
    calibrateVisuals(analyser, Array(100).fill(level));
    return { analyser, name, input: false, audible: true };
  };
  const voices = [make('bass', 0.0625), make('vocals', 0.25)];
  const m = createMusicalMotion();
  updateMusicalMotion(m, voices, 0, true);
  assert.ok(m.levels.bass > 0.6 && Math.abs(m.levels.bass - m.levels.vocals) < 0.09);
  voices[1].audible = false;
  updateMusicalMotion(m, voices, 0, false);
  assert.equal(m.levels.vocals, 0);
  assert.ok(m.gestures.vocals.history.every((x) => x === 0));
  voices[0].analyser.getFloatTimeDomainData = (a) => a.fill(0);
  for (let i = 1; i <= 120; i++) updateMusicalMotion(m, voices, i / 60, true);
  assert.ok(m.levels.bass < 0.001);
});

test('ink has near misses, smooth reflections and rare exact corner celebrations', () => {
  for (let role = 0; role < 4; role++) {
    let last = inkPosition(0, role),
      hits = 0,
      misses = 0;
    for (let i = 1; i <= 1200 * 60; i++) {
      const now = inkPosition(i / 60, role);
      assert.ok(Math.abs(now.x - last.x) < 0.002 && Math.abs(now.y - last.y) < 0.002);
      const gap = Math.max(Math.min(now.x, 1 - now.x), Math.min(now.y, 1 - now.y));
      if (gap > 0.006 && gap < 0.02 && now.age > 1) misses++;
      if (now.age < last.age) {
        hits++;
        assert.ok([0, 1].includes(now.x) && [0, 1].includes(now.y));
      }
      last = now;
    }
    assert.ok(hits >= 1 && hits <= 2);
    assert.ok(misses > 0);
  }
});

test('retired patterns still play in saved recordings', () => {
  for (const id of ['moire-silk', 'ectoplasm']) {
    assert.ok(supportsVisualizer(id));
    assert.ok(!visualizerOptions.some((o) => o.value === id));
  }
});

test('GTA signs show the complete shuffled route before repeating, including across a seek', () => {
  const read = (index: number) => destination(Math.floor(index / 2), index % 2 ? 1 : -1);
  const signs = destinations.map((_, i) => read(i));
  assert.equal(signs.length, 45);
  assert.equal(new Set(signs).size, signs.length);
  assert.deepEqual(new Set(signs), new Set(destinations));
  for (const place of ["Franklin's Tower", 'Gamehenge', '渋谷109', '銀記腸粉店', 'La Sagrada Família', '43.78725° N, 102.19097° E'] as const) {
    assert.ok(signs.includes(place));
  }
  assert.deepEqual(signs.map((_, i) => read(signs.length + i)), signs);
  assert.equal(read(7), signs[7]);
});

test('Kaleidoscope uses one shared lens', () => {
  assert.ok(isCombinedVisualizer('kaleidoscope'));
});

test('stereo bass survives mono cancellation, tracks source energy and clears on mute', () => {
  const analyser = {
    fftSize: 128,
    getFloatTimeDomainData: (out: Float32Array) => out.fill(0),
  } as unknown as AnalyserNode;
  const env = [0.02, 0.06, 0.03, 0.01];
  assert.equal(stereoEnvelopeAt(env, 0), 0.02);
  assert.ok(Math.abs(stereoEnvelopeAt(env, 0.05) - 0.04) < 1e-8);
  assert.equal(stereoEnvelopeAt(env, 0.2), 0);
  assert.equal(stereoEnvelopeAt(undefined, 1), 0);
  const rms = stereoEnvelopeAt(env, 0.075);
  const state = createMusicalMotion();
  const bass = { name: 'bass.mp3', input: false, audible: true, analyser, stereoRms: rms };
  updateMusicalMotion(state, [bass], 1, true);
  const full = state.levels.bass;
  assert.ok(full > 0.2);
  bass.stereoRms *= 0.5;
  updateMusicalMotion(state, [bass], 2, true);
  assert.ok(state.levels.bass > 0 && state.levels.bass < full);
  bass.audible = false;
  updateMusicalMotion(state, [bass], 2.01, true);
  assert.equal(state.levels.bass, 0);
  assert.ok(state.gestures.bass.history.every((level) => level === 0));
});
