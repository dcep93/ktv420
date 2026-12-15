import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawArtScene } from '../stems/player/visuals/artScenes';
import { createMusicalMotion, musicalPulse, updateMusicalMotion } from '../stems/player/visuals/musicalMotion';
import { lampResponse, sceneColors, type StemVoice } from '../stems/player/visuals/stemScene';

function source(name: string) {
  let level = 0;
  const voice: StemVoice = { name, input: false, audible: true, analyser: {
    fftSize: 128, frequencyBinCount: 64, context: { sampleRate: 44100 },
    getFloatTimeDomainData(buffer: Float32Array) { buffer.fill(level); },
    getByteFrequencyData(buffer: Uint8Array) { buffer.fill(0); },
  } as unknown as AnalyserNode };
  return { voice, set(value: number) { level = value; } };
}

// Measure painted opacity after each scene's brightness curve.
function lamps(mode: 'disco-ball' | 'glassworks', role: 'bass' | 'vocals' | 'other') {
  const stem = source(role);
  const prefix = 'rgba(' + sceneColors[role] + ',';
  let peak = 0;
  const gradient = () => ({ addColorStop() {} });
  const context = new Proxy({
    createRadialGradient: gradient, createLinearGradient: gradient,
    set fillStyle(value: string | CanvasGradient) {
      if (typeof value === 'string' && value.startsWith(prefix)) peak = Math.max(peak, Number(value.slice(prefix.length, -1)));
    },
  }, { get: (target, key) => Reflect.get(target, key) ?? (() => {}) });
  const canvas = { width: 640, height: 360, getContext: () => context } as unknown as HTMLCanvasElement;
  return (time: number, amplitude: number) => {
    stem.set(amplitude);
    peak = 0;
    drawArtScene(mode, canvas, [stem.voice], time, true);
    return peak;
  };
}

for (const mode of ['disco-ball', 'glassworks'] as const) {
  test(mode + ' reveals short rests without blinking off, across refresh rates', () => {
    for (const role of ['bass', 'vocals', 'other'] as const) for (const fps of [30, 60, 120]) {
      const draw = lamps(mode, role);
      const peak = draw(0, .14);
      assert.ok(peak > .3);
      assert.equal(draw(0, 0), peak);
      for (let frame = 1; frame < fps / 10; frame++) draw(frame / fps, 0);
      const dip = draw(.1, 0) / peak;
      assert.ok(dip > .15 && dip < .25, role + ' after 100 ms at ' + fps + ' fps');
      for (let frame = 1; frame < fps / 10; frame++) draw(.1 + frame / fps, .14);
      assert.ok(draw(.2, .14) > .9 * peak);
    }
  });

  test(mode + ' smooths small fluctuations and preserves a sustained quiet note', () => {
    const draw = lamps(mode, 'other');
    const peak = draw(0, .14);
    for (let i = 1; i <= 30; i++) {
      const ratio = draw(i / 60, i % 2 ? .125 : .155) / peak;
      assert.ok(ratio > .94 && ratio < 1.06);
    }
    for (let i = 31; i < 60; i++) draw(i / 60, .01);
    const quiet = draw(1, .01);
    assert.ok(quiet > 0 && quiet < .3 * peak);
    for (let i = 61; i < 90; i++) draw(i / 60, 0);
    assert.equal(draw(1.5, 0), 0);
  });
}

test('lamp smoothing preserves drum levels and flashes', () => {
  const stem = source('drums');
  const original = createMusicalMotion(), lamps = createMusicalMotion();
  for (let frame = 0; frame < 60; frame++) {
    stem.set(frame % 12 === 1 ? .18 : 0);
    updateMusicalMotion(original, [stem.voice], frame / 60, true);
    updateMusicalMotion(lamps, [stem.voice], frame / 60, true, lampResponse);
    assert.equal(lamps.levels.drums, original.levels.drums);
    assert.equal(musicalPulse(lamps, 'drums', 15), musicalPulse(original, 'drums', 15));
  }
});
