import test from 'node:test';
import assert from 'node:assert/strict';
import { getLogarithmicVolumeGain } from '../stems/player/mixerGain';
import { changeStemVolume, sliderToStoredVolume, storedVolumeToSlider } from '../stems/player/stemVolumeControl';

const near = (actual: number, expected: number, tolerance = 1e-10) =>
  assert.ok(Math.abs(actual - expected) < tolerance, `${actual} != ${expected}`);
const ids = ['original', 'bass', 'drums', 'vocals'];
const fromPositions = (positions: Record<string, number>) =>
  Object.fromEntries(Object.entries(positions).map(([id, value]) => [id, sliderToStoredVolume(value)]));
const expectPositions = (volumes: Record<string, number>, positions: Record<string, number>) => {
  for (const [id, position] of Object.entries(positions)) near(storedVolumeToSlider(volumes[id]), position);
};

test('display attenuation produces useful gains while preserving legacy playback', () => {
  for (const [position, gain] of [[.2, .04], [.6, .36]]) {
    near(getLogarithmicVolumeGain(sliderToStoredVolume(position)), gain, 1e-12);
  }
  assert.equal(getLogarithmicVolumeGain(.5), 10 ** (-32 / 20));
  near(storedVolumeToSlider(.5), 10 ** (-.8));
});

test('display endpoints retain silence, unity at half travel, and +16 dB boost', () => {
  for (const position of [0, 1, 2]) {
    assert.equal(sliderToStoredVolume(position), position);
    assert.equal(storedVolumeToSlider(position), position);
  }
  assert.equal(getLogarithmicVolumeGain(sliderToStoredVolume(0)), 0);
  assert.equal(getLogarithmicVolumeGain(sliderToStoredVolume(1)), 1);
  assert.equal(getLogarithmicVolumeGain(sliderToStoredVolume(2)), 10 ** (16 / 20));
});

test('every .01 display step strictly increases gain, including the bottom tail', () => {
  let previousGain = 0;
  for (let step = 1; step <= 200; step++) {
    const gain = getLogarithmicVolumeGain(sliderToStoredVolume(step / 100));
    assert.ok(gain > previousGain, `gain must increase at display step ${step}`);
    previousGain = gain;
  }
});

test('the low tail and unity joins are continuous in both coordinate directions', () => {
  for (const position of [.05, 1]) {
    const stored = sliderToStoredVolume(position);
    near(sliderToStoredVolume(position - 1e-10), stored, 1e-8);
    near(sliderToStoredVolume(position + 1e-10), stored, 1e-8);
    near(storedVolumeToSlider(stored - 1e-10), position, 1e-8);
    near(storedVolumeToSlider(stored + 1e-10), position, 1e-8);
  }
  near(getLogarithmicVolumeGain(sliderToStoredVolume(.05)), .05 ** 2);
});

test('both coordinate scales round trip over the full range', () => {
  for (let step = 0; step <= 200; step++) {
    const value = step / 100;
    near(storedVolumeToSlider(sliderToStoredVolume(value)), value);
    near(sliderToStoredVolume(storedVolumeToSlider(value)), value);
    if (value >= 1) {
      assert.equal(sliderToStoredVolume(value), value);
      assert.equal(storedVolumeToSlider(value), value);
    }
  }
});

test('conversion clamps outside the coordinate domain and treats NaN as silence', () => {
  for (const convert of [sliderToStoredVolume, storedVolumeToSlider]) {
    for (const value of [-Infinity, -1, NaN]) assert.equal(convert(value), 0);
    for (const value of [3, Infinity]) assert.equal(convert(value), 2);
  }
});

test('an unlocked edit changes only its own stored volume', () => {
  const initial = { original: .1234567890123456, bass: 1, drums: .8, vocals: .6 };
  const next = changeStemVolume(initial, {}, ids, 'bass', .2);
  assert.deepEqual(next, { ...initial, bass: sliderToStoredVolume(.2) });
});

test('locked changes move unlocked peers by an equal inverse display distance', () => {
  const initial = fromPositions({ original: .6, bass: .2, drums: .8, vocals: .4 });
  const locks = { bass: true, vocals: true };
  const next = changeStemVolume(initial, locks, ids, 'bass', .4);
  expectPositions(next, { original: .4, bass: .4, drums: .6, vocals: .4 });
  assert.equal(next.vocals, initial.vocals);
  const back = changeStemVolume(next, locks, ids, 'bass', .2);
  expectPositions(back, { original: .6, bass: .2, drums: .8, vocals: .4 });
});

test('Original can drive linking and all locked peers remain protected', () => {
  const initial = fromPositions({ original: 1, bass: .2, drums: .6, vocals: .8 });
  expectPositions(changeStemVolume(initial, { original: true }, ids, 'original', .5),
    { original: .5, bass: .7, drums: 1.1, vocals: 1.3 });
  const allLocked = Object.fromEntries(ids.map(id => [id, true]));
  assert.deepEqual(changeStemVolume(initial, allLocked, ids, 'original', .5),
    { ...initial, original: sliderToStoredVolume(.5) });
});

test('saturation discards overshoot and reversal starts from current display positions', () => {
  const active = ['bass', 'drums'];
  const locks = { bass: true };
  const saturated = changeStemVolume(fromPositions({ bass: 1, drums: .2 }), locks, active, 'bass', 2);
  assert.deepEqual(saturated, { bass: 2, drums: 0 });
  assert.deepEqual(changeStemVolume(saturated, locks, active, 'bass', 3), saturated);
  expectPositions(changeStemVolume(saturated, locks, active, 'bass', 1.5), { bass: 1.5, drums: .5 });
  const lower = changeStemVolume(fromPositions({ bass: .1, drums: 1.95 }), locks, active, 'bass', -1);
  assert.deepEqual(lower, { bass: 0, drums: 2 });
  expectPositions(changeStemVolume(lower, locks, active, 'bass', .1), { bass: .1, drums: 1.9 });
});

test('100 rapid inputs reach exact zero and unlocking stops inverse motion immediately', () => {
  let volumes: Record<string, number> = { bass: 1, drums: 1 };
  for (let step = 1; step <= 100; step++) {
    volumes = changeStemVolume(volumes, { bass: true }, ['bass', 'drums'], 'bass', 1 + step / 100);
  }
  assert.equal(volumes.drums, 0);
  assert.equal(getLogarithmicVolumeGain(volumes.drums), 0);
  assert.deepEqual(changeStemVolume(volumes, {}, ['bass', 'drums'], 'bass', 1), { bass: 1, drums: 0 });
});

test('reset to unity participates in display-coordinate linking', () => {
  const initial = fromPositions({ original: .8, bass: .4 });
  const next = changeStemVolume(initial, { bass: true }, ['original', 'bass'], 'bass', 1);
  assert.equal(next.bass, 1);
  expectPositions(next, { original: .2, bass: 1 });
});

test('unknown or nonfinite targets return the original record', () => {
  const initial = { bass: .5 };
  for (const target of [NaN, Infinity, -Infinity]) {
    assert.equal(changeStemVolume(initial, {}, ['bass'], 'bass', target), initial);
  }
  assert.equal(changeStemVolume(initial, {}, ['bass'], 'unknown', 1), initial);
});

test('input records remain immutable and missing active values default to unity', () => {
  const initial = Object.freeze({ bass: 1 });
  const locks = Object.freeze({ bass: true });
  const active = Object.freeze(['original', 'bass']);
  const next = changeStemVolume(initial, locks, active, 'bass', .5);
  expectPositions(next, { original: 1.5, bass: .5 });
  assert.deepEqual(initial, { bass: 1 });
  assert.deepEqual(locks, { bass: true });
  assert.deepEqual(active, ['original', 'bass']);
  assert.deepEqual(changeStemVolume(initial, {}, active, 'bass', 1), initial);
});

test('unchanged, protected and stale numeric values are preserved exactly', () => {
  const initial = { original: .1234567890123456, bass: 1, drums: -0, vocals: 2.123456789012345, stale: -.123456789012345 };
  const next = changeStemVolume(initial, { bass: true, original: true, vocals: true }, ids, 'bass', 1.5);
  for (const id of ['original', 'drums', 'vocals', 'stale'] as const) assert.equal(next[id], initial[id]);
  assert.deepEqual(changeStemVolume(initial, {}, ids, 'bass', 1), initial);
});

test('locked reset at unity preserves arbitrary peer values exactly when there is no display movement', () => {
  const initial = { bass: 1, original: .1234567890123456 };
  for (const target of [1, 1 + 1e-13, 1 - 1e-13]) {
    assert.equal(changeStemVolume(initial, { bass: true }, ['bass', 'original'], 'bass', target), initial);
  }
});

test('locked input beyond an already reached bound preserves arbitrary peer values exactly', () => {
  for (const [position, targets] of [[0, [0, -1]], [2, [2, 3]]] as const) {
    const initial = { bass: position, original: .1234567890123456, drums: .9876543210987654 };
    for (const target of targets) {
      assert.equal(changeStemVolume(initial, { bass: true }, ['bass', 'original', 'drums'], 'bass', target), initial);
    }
  }
});

test('repeated attenuation inputs preserve the original record despite conversion residue', () => {
  for (let step = 1; step <= 100; step++) {
    const position = step / 100;
    const initial = { bass: sliderToStoredVolume(position), original: .1234567890123456 };
    assert.equal(
      changeStemVolume(initial, { bass: true }, ['bass', 'original'], 'bass', position),
      initial,
      `repeated display input at ${position} must preserve all stored values exactly`,
    );
  }
});

test('residue-only endpoint inputs set exact mute, unity and maximum without changing peers', () => {
  for (const [stored, target] of [[1e-12, 0], [1 - 1e-13, 1], [1 + 1e-13, 1], [2 - 1e-13, 2]]) {
    for (const locked of [false, true]) {
      const initial = { bass: stored, original: .1234567890123456 };
      const next = changeStemVolume(initial, { bass: locked }, ['bass', 'original'], 'bass', target);
      assert.deepEqual(next, { ...initial, bass: target });
      if (target === 0) assert.equal(getLogarithmicVolumeGain(next.bass), 0);
      assert.equal(initial.bass, stored);
    }
  }
});

test('exclusive mute or lock selects exactly one visible stem, preserving the hidden input',async()=>{
  const {toggleStemFlag}=await import('../stems/player/stemVolumeControl');
  const tracks=ids.map(id=>({id,isInput:id==='original'}));
  for(const selected of [false,true]){
    const start={original:true,bass:selected,drums:true,vocals:true};
    const click=toggleStemFlag(start,tracks,'bass',false);
    assert.deepEqual(click,{...start,bass:!selected});
    assert.deepEqual(toggleStemFlag(click,tracks,'bass',true),{original:true,bass:true,drums:false,vocals:false});
  }
});
