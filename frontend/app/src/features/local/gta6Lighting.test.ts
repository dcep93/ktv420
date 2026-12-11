import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGta6AudioState } from '../stems/player/visuals/gta6Audio';
import { gta6HitPulse, gta6FixtureEnergy, gta6BassDrive } from '../stems/player/visuals/gta6Effects';

test('drum hits rise quickly and leave a dark interval instead of sustained illumination', () => {
  const audio = createGta6AudioState();
  audio.drumHits.count = 1; audio.drumHits.strengths[0] = .5;
  const pulse = (time: number) => gta6HitPulse(audio.drumHits, time, 9);
  assert.equal(pulse(0), 0);
  assert.ok(pulse(.03) > .7);
  assert.ok(pulse(.2) < pulse(.03) / 3);
  assert.ok(pulse(.5) < .015);
  for (let i = 0; i < 60; i++) assert.ok(pulse(i / 60) >= 0 && pulse(i / 60) <= 1);
});

test('drum light follows absolute hit strength, remains independent and propagates down fixtures', () => {
  const audio = createGta6AudioState();
  Object.assign(audio.levels, { bass: 1, vocals: 1, other: 1 });
  assert.equal(gta6FixtureEnergy(audio, 62), 0);
  audio.levels.drums = .2; audio.effectTime = .1;
  const baseline = gta6FixtureEnergy(audio, 62);
  audio.drumHits.count = 1; audio.drumHits.strengths[0] = .1;
  const quiet = gta6FixtureEnergy(audio, 62);
  audio.drumHits.strengths[0] = .6;
  const loud = gta6FixtureEnergy(audio, 62);
  assert.ok(baseline < quiet && quiet < loud && loud <= 1);
  assert.ok(loud > gta6FixtureEnergy(audio, 250));
});

test('bass glow has a larger dynamic range in Party, with no solo normalization', () => {
  const audio = createGta6AudioState();
  assert.equal(gta6BassDrive(audio, false), 0);
  audio.levels.bass = .1;
  const quiet = gta6BassDrive(audio, false);
  audio.levels.bass = .5;
  assert.ok(gta6BassDrive(audio, false) > quiet);
  audio.bassHits.count = 1; audio.bassHits.strengths[0] = .5; audio.effectTime = .05;
  assert.ok(gta6BassDrive(audio, true) > gta6BassDrive(audio, false));
  assert.ok(gta6BassDrive(audio, true) <= 1);
});
