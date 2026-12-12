import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calibrateVisuals, visualRms } from '../stems/player/visuals/analysis';
import { inkPosition } from '../stems/player/visuals/inkTank';
import { supportsVisualizer, visualizerOptions } from '../stems/player/visualizerOptions';
import { createMusicalMotion, updateMusicalMotion } from '../stems/player/visuals/musicalMotion';

test('visual calibration ignores rests and rare peaks while retaining the fader range', () => {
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

test('squares reflect continuously and visit exact corners between frames', () => {
  for (let role = 0; role < 4; role++) {
    let last = inkPosition(0, role),
      hits = 0;
    for (let i = 1; i <= 120 * 60; i++) {
      const now = inkPosition(i / 60, role);
      assert.ok(Math.abs(now.x - last.x) < 0.002 && Math.abs(now.y - last.y) < 0.002);
      if (now.age < last.age) {
        hits++;
        assert.ok([0, 1].includes(now.x) && [0, 1].includes(now.y));
      }
      last = now;
    }
    assert.ok(hits >= 2);
  }
});

test('retired patterns still play in saved recordings', () => {
  for (const id of ['moire-silk', 'ectoplasm']) {
    assert.ok(supportsVisualizer(id));
    assert.ok(!visualizerOptions.some((o) => o.value === id));
  }
});
