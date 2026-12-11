import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGta6AudioState } from '../stems/player/visuals/gta6Audio';
import { createGta6SceneLight, updateGta6SceneLight, drawGta6SceneLight } from '../stems/player/visuals/gta6Effects';

test('scene illumination rises gently, fades through silence, freezes on pause and clears on mute', () => {
  const audio = createGta6AudioState(), state = createGta6SceneLight();
  assert.equal(updateGta6SceneLight(state, audio, 0, true, true), 0);
  audio.levels.drums = 1;
  const first = updateGta6SceneLight(state, audio, 1 / 60, true, true);
  assert.ok(first > 0 && first < .15, 'a hit cannot instantly flash the full illumination');
  for (let frame = 2; frame <= 12; frame++) updateGta6SceneLight(state, audio, frame / 60, true, true);
  const peak = state.level;
  assert.ok(peak > .5 && peak <= .65);
  audio.levels.drums = 0;
  assert.equal(updateGta6SceneLight(state, audio, .2, false, true), peak);
  const tail = updateGta6SceneLight(state, audio, .3, true, true);
  assert.ok(tail > peak * .5 && tail < peak * .7);
  assert.equal(updateGta6SceneLight(state, audio, .3, false, false), 0);
});

test('scene illumination follows fixture chases and absolute drum level, excluding other stems', () => {
  const measure = (drums: number) => {
    const audio = createGta6AudioState();
    Object.assign(audio.levels, { drums, bass: 1, vocals: 1, other: 1 });
    return updateGta6SceneLight(createGta6SceneLight(), audio, 0, true, true);
  };
  assert.equal(measure(0), 0);
  assert.ok(measure(.1) < measure(.5));
  const audio = createGta6AudioState(); audio.levels.drums = .2;
  const baseline = updateGta6SceneLight(createGta6SceneLight(), audio, 0, true, true);
  audio.drumHits.count = 1; audio.drumHits.strengths[0] = 1;
  audio.effectTime = .1;
  assert.ok(updateGta6SceneLight(createGta6SceneLight(), audio, 0, true, true) > baseline);
});

test('illumination timing is consistent across refresh rates and resets on seeks', () => {
  const values = [30, 60, 120].map(fps => {
    const audio = createGta6AudioState(), state = createGta6SceneLight();
    updateGta6SceneLight(state, audio, 0, true, true); audio.levels.drums = 1;
    for (let frame = 1; frame <= fps / 5; frame++) updateGta6SceneLight(state, audio, frame / fps, true, true);
    const value = state.level;
    assert.equal(updateGta6SceneLight(state, audio, .2, true, true), value);
    audio.levels.drums = .1;
    const fresh = updateGta6SceneLight(createGta6SceneLight(), audio, 0, false, true);
    assert.equal(updateGta6SceneLight(state, audio, 0, false, true), fresh);
    return value;
  });
  values.forEach(value => assert.ok(Math.abs(value - values[0]) < 1e-12));
});

test('whole-scene light is capped and restores the canvas blending state', () => {
  for (const party of [false, true]) {
    let depth = 0, style = '', fills = 0;
    const c = {
      save() { depth++; }, restore() { depth--; },
      set fillStyle(value: string) { style = value; },
      fillRect() { fills++; },
    } as unknown as CanvasRenderingContext2D;
    drawGta6SceneLight(c, 100, 100, 0, party); assert.equal(fills, 0);
    drawGta6SceneLight(c, 100, 100, 10, party);
    assert.equal(depth, 0); assert.equal(fills, 1);
    assert.equal(style, `rgba(255,226,190,${party ? .035 : .025})`);
  }
});
