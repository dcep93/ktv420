import test from 'node:test';
import assert from 'node:assert/strict';
import { createPatternAudio, updatePatternAudio } from '../stems/player/visuals/patternAudio';
import type { VisualizerInputs } from '../stems/player/visualizers';
function fixture() {
  const spectrum = new Uint8Array(1024);
  const analyser = { fftSize: 2048, frequencyBinCount: 1024,
    getByteFrequencyData(target: Uint8Array) { target.set(spectrum); } } as AnalyserNode;
  const input = { analyser, sampleRate: 48000, currentTime: 0, isPlaying: true } as VisualizerInputs;
  const state = createPatternAudio();
  const step = (time: number, playing = true) => updatePatternAudio(state, { ...input, currentTime: time, isPlaying: playing });
  return { spectrum, state, step };
}
test('silence stays empty and low/high spectra occupy their own lanes', () => {
  const { spectrum, state, step } = fixture(); step(0); step(.05);
  assert.deepEqual([...state.levels, ...state.attacks], [0,0,0,0,0,0]);
  spectrum.fill(200, 2, 11); step(.1);
  assert.ok(state.levels[0] > .1); assert.ok(state.attacks[0] > .5);
  assert.equal(state.levels[1], 0); assert.equal(state.levels[2], 0);
  spectrum.fill(200, 100, 600); step(.15);
  assert.ok(state.levels[2] > .1); assert.ok(state.attacks[2] > .5); assert.equal(state.levels[1], 0);
});
test('a sustained tone retains energy while its attack decays', () => {
  const { spectrum, state, step } = fixture(); step(0);
  spectrum.fill(180, 2, 11); step(.05); const attack = state.attacks[0];
  for (let n = 2; n <= 20; n++) step(n * .05);
  assert.ok(state.levels[0] > .6); assert.ok(state.attacks[0] < attack * .001);
});
test('pause freezes frame data despite clock reconciliation and seeks clear stale energy', () => {
  const { spectrum, state, step } = fixture(); step(0); spectrum.fill(200); step(.05);
  const before = { levels: [...state.levels], attacks: [...state.attacks], phase: state.phase, time: state.time };
  spectrum.fill(0); step(.045, false); step(.045, false);
  assert.deepEqual({ levels: [...state.levels], attacks: [...state.attacks], phase: state.phase, time: state.time }, before);
  const revision = state.revision; step(10, false);
  assert.equal(state.revision, revision + 1); assert.equal(state.time, 10);
  assert.deepEqual([...state.levels, ...state.attacks], [0,0,0,0,0,0]);
  step(10.05); assert.equal(state.attacks[0], 0);
});
test('separate stems never share envelope or spectral history', () => {
  const a = fixture(), b = fixture(); a.step(0); b.step(0);
  a.spectrum.fill(255); a.step(.05); b.step(.05);
  assert.ok(a.state.levels[0] > 0); assert.equal(b.state.levels[0], 0);
});
