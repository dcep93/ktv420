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

test('plate softens short hits and lingers through gaps before fading to silence', () => {
  const scene = plate();
  assert.equal(scene.draw(0), 0);
  scene.setAmplitude(.2);
  const first = scene.draw(1 / 60);
  assert.ok(first > .005 && first < .025, 'the first frame responds without a bright flash');
  scene.draw(2 / 60);
  const peak = scene.draw(3 / 60);
  assert.ok(peak > .1 && peak < .15, 'a 50 ms hit is visible but softened');
  scene.setAmplitude(0);
  for (let frame = 4; frame < 9; frame++) scene.draw(frame / 60);
  const tail = scene.draw(9 / 60);
  assert.ok(tail > peak * .35 && tail < peak * .5, 'a 100 ms gap retains a visible, fading image');
  let previous = tail;
  for (let frame = 10; frame <= 63; frame++) {
    const current = scene.draw(frame / 60);
    assert.ok(current < previous, 'silence fades smoothly without a brightness floor');
    previous = current;
  }
  assert.ok(previous < .0001, 'the image still becomes dark during sustained silence');
});

test('rapid repeated hits sustain the artwork instead of flashing on and off', () => {
  const scene = plate(); scene.draw(0);
  const settled: number[] = [];
  for (let frame = 1; frame <= 120; frame++) {
    scene.setAmplitude((frame - 1) % 6 < 3 ? .2 : 0);
    const opacity = scene.draw(frame / 60);
    if (frame > 114) settled.push(opacity);
  }
  const peak = Math.max(...settled), trough = Math.min(...settled);
  assert.ok(peak > .1, 'repeated hits must remain clearly visible');
  assert.ok(trough > peak * .6, 'short gaps must not blink the artwork off');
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
