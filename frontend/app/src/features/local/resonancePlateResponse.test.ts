import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawArtScene } from '../stems/player/visuals/artScenes';
import type { StemVoice } from '../stems/player/visuals/stemScene';

function plate() {
  let amplitude = 0, opacity = 0;
  const voice: StemVoice = { name: 'vocals.mp3', input: false, audible: true, analyser: {
    fftSize: 128, frequencyBinCount: 64, context: { sampleRate: 44100 },
    getFloatTimeDomainData(buffer: Float32Array) { buffer.fill(amplitude); },
    getByteFrequencyData(buffer: Uint8Array) { buffer.fill(0); },
  } as unknown as AnalyserNode };
  const context = {
    save() {}, restore() {}, setTransform() {}, fillRect() {}, beginPath() {}, rect() {}, fill() {},
    set fillStyle(value: string) {
      if (value.startsWith('rgba(')) opacity = Number(value.slice(value.lastIndexOf(',') + 1, -1));
    },
  } as unknown as CanvasRenderingContext2D;
  const canvas = { width: 100, height: 100, getContext: () => context } as unknown as HTMLCanvasElement;
  const artwork = { width: 1, height: 1, grains: new Float32Array([.5, .5, 1, 2]) };
  return {
    voice,
    setAmplitude(value: number) { amplitude = value; },
    draw(time: number, playing = true) {
      opacity = 0;
      drawArtScene('resonance-plate', canvas, [voice], time, playing, artwork);
      return opacity;
    },
  };
}

test('plate shows a short hit promptly and clears its tail before the next hit', () => {
  const scene = plate();
  assert.equal(scene.draw(0), 0);
  scene.setAmplitude(.2);
  assert.ok(scene.draw(1 / 60) > .08, 'the first frame must visibly respond');
  scene.draw(2 / 60);
  const peak = scene.draw(3 / 60);
  assert.ok(peak > .28 && peak < .35, 'a 50 ms hit retains most of its brightness');
  scene.setAmplitude(0);
  for (let frame = 4; frame < 9; frame++) scene.draw(frame / 60);
  assert.ok(scene.draw(9 / 60) < .001, 'the light must recede promptly after the hit');
});

test('plate attack and release agree at 30, 60 and 120 fps', () => {
  const results = [30, 60, 120].map(fps => {
    const scene = plate(); scene.draw(0); scene.setAmplitude(.2);
    for (let frame = 1; frame < fps / 10; frame++) scene.draw(frame / fps);
    const peak = scene.draw(.1);
    scene.setAmplitude(0);
    for (let frame = 1; frame < fps / 10; frame++) scene.draw(.1 + frame / fps);
    return [peak, scene.draw(.2)];
  });
  for (const result of results) for (let i = 0; i < 2; i++) {
    assert.ok(Math.abs(result[i] - results[0][i]) < 1e-10);
  }
});

test('plate response holds on pause, clears on mute, and resets on seek', () => {
  const scene = plate(); scene.draw(0); scene.setAmplitude(.2);
  const peak = scene.draw(.1);
  assert.equal(scene.draw(.1), peak, 'duplicate timestamps must not advance smoothing');
  scene.setAmplitude(0);
  for (let frame = 0; frame < 10; frame++) assert.ok(Math.abs(scene.draw(.1, false) - peak) < 1e-7);
  scene.voice.audible = false;
  assert.equal(scene.draw(.1, false), 0);
  scene.voice.audible = true; scene.setAmplitude(.1);
  assert.ok(Math.abs(scene.draw(0) - .35 ** 3) < 1e-7, 'seek must use the new signal immediately');
});
