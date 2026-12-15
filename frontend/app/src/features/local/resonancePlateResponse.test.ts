import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawArtScene } from '../stems/player/visuals/artScenes';
import type { StemVoice } from '../stems/player/visuals/stemScene';

function plate(name = 'vocals.mp3', role = 2) {
  let amplitude = 0, opacity = 0;
  const voice: StemVoice = { name, input: false, audible: true, analyser: {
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
  const artwork = { width: 1, height: 1, grains: new Float32Array([.5, .5, 1, role]) };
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
  assert.ok(first > .15 && first < .25, 'the first frame remains well below the settled level');
  scene.draw(2 / 60);
  const peak = scene.draw(3 / 60);
  assert.ok(peak > .4 && peak < .55, 'a 50 ms hit is visible but softened');
  scene.setAmplitude(0);
  for (let frame = 4; frame < 9; frame++) scene.draw(frame / 60);
  const tail = scene.draw(9 / 60);
  assert.ok(tail > peak * .4 && tail < peak * .45, 'a 100 ms gap retains a visible, fading image');
  let previous = tail;
  for (let frame = 10; frame <= 183; frame++) {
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
  assert.ok(trough > peak * .64, 'short gaps must not blink the artwork off');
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
  assert.ok(Math.abs(scene.draw(0) - .35) < 1e-7, 'seek must use the new signal immediately');
});

test('quiet audible Other renders visibly without becoming fully opaque', () => {
  const scene = plate('other.mp3', 3); scene.draw(0); scene.setAmplitude(.02);
  let opacity = 0;
  for (let frame = 1; frame <= 60; frame++) opacity = scene.draw(frame / 60);
  assert.ok(opacity > .06 && opacity < .08, 'quiet Other should produce a restrained teal layer');
  scene.setAmplitude(.01);
  for (let frame = 61; frame <= 180; frame++) opacity = scene.draw(frame / 60);
  assert.ok(opacity > .03 && opacity < .04, 'halving the signal must visibly dim the lone stem');
  scene.voice.audible = false;
  assert.equal(scene.draw(181 / 60), 0, 'mute still clears the layer immediately');
});
