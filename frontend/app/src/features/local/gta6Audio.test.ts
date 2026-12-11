import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGta6AudioState, updateGta6Audio, gta6VocalPhrase } from '../stems/player/visuals/gta6Audio';
import type { StemVoice } from '../stems/player/visuals/stemScene';
function source(name: string, amplitude = .15, harmonic = 1) {
  const control = { amplitude, harmonic, band: -1 };
  const voice: StemVoice = { name, input: name === 'original', audible: true, analyser: {
    fftSize: 2048, frequencyBinCount: 1024, context: { sampleRate: 48000 },
    getFloatTimeDomainData(a: Float32Array) {
      for (let i = 0; i < a.length; i++) a[i] = control.amplitude * Math.sin(i * Math.PI * 2 / 128 * control.harmonic);
    },
    getByteFrequencyData(a: Uint8Array) {
      a.fill(control.band < 0 ? 180 : 0);
      if (control.band >= 0) for (let i = 0; i < a.length; i++) {
        const hz = i * 48000 / 2048;
        const bounds = [[100,300],[300,800],[800,2000],[2000,5000],[5000,10000]][control.band];
        if (hz >= bounds[0] && hz < bounds[1]) a[i] = 220;
      }
    },
  } as AnalyserNode };
  return { voice, control };
}
const roles = ['drums','bass','vocals','other'] as const;
test('absolute sensitivity is zero at silence and monotonic from quiet to loud', () => {
  for (const role of [...roles, 'original']) {
    const values = [0,.001,.01,.08,.3].map(amplitude => {
      const { voice } = source(role, amplitude);
      return { ...updateGta6Audio(createGta6AudioState(), [voice], 0, true).levels };
    });
    for (const target of role === 'original' ? roles : [role as typeof roles[number]]) {
      assert.equal(values[0][target], 0);
      for (let i = 1; i < values.length; i++) assert.ok(values[i][target] > values[i-1][target], `${role}/${target} increases`);
    }
  }
});
test('solo roles isolate spatial layers and original explicitly drives composite layers', () => {
  for (const role of roles) {
    const state = updateGta6Audio(createGta6AudioState(), [source(role).voice], 0, true);
    for (const target of roles) assert.equal(state.levels[target] > 0, role === target);
  }
  const state = updateGta6Audio(createGta6AudioState(), [source('original').voice], 0, true);
  assert.ok(roles.every(role => state.levels[role] > 0));
  assert.ok(state.vocalSamples.some(value => value !== 0));
  assert.ok(state.otherBands.every(value => value > 0));
});
test('Other frequency redistribution changes relative panel heights at equal RMS', () => {
  const { voice, control } = source('other');
  control.band = 0;
  const low = Array.from(updateGta6Audio(createGta6AudioState(), [voice], 0, true).otherBands);
  control.band = 4;
  const high = Array.from(updateGta6Audio(createGta6AudioState(), [voice], 0, true).otherBands);
  assert.ok(low[0] > low[4] * 3); assert.ok(high[4] > high[0] * 3);
  control.amplitude = 0;
  assert.ok(updateGta6Audio(createGta6AudioState(), [voice], 0, true).otherBands.every(value => value === 0));
});
test('vocal geometry preserves different real waveform shapes and reuses bounded buffers', () => {
  const a = updateGta6Audio(createGta6AudioState(), [source('vocals', .15, 1).voice], 0, true);
  const b = updateGta6Audio(createGta6AudioState(), [source('vocals', .15, 3).voice], 0, true);
  assert.notDeepEqual(a.vocalSamples, b.vocalSamples);
  assert.ok(a.vocalSamples.every(value => Math.abs(value) <= 1));
  const samples = a.vocalSamples, bands = a.otherBands;
  updateGta6Audio(a, [source('vocals').voice], .016, true);
  assert.equal(a.vocalSamples, samples); assert.equal(a.otherBands, bands);
});
test('mute clears envelopes, waveform, bands and onset history immediately', () => {
  const state = createGta6AudioState(), src = source('original', 0);
  updateGta6Audio(state, [src.voice], 0, true); src.control.amplitude = .3;
  updateGta6Audio(state, [src.voice], .1, true);
  assert.ok(state.drumHits.count > 0 && state.bassHits.count > 0);
  src.voice.audible = false; updateGta6Audio(state, [src.voice], .1, true);
  assert.ok(roles.every(role => state.levels[role] === 0));
  assert.equal(state.drumHits.count, 0); assert.equal(state.bassHits.count, 0);
  assert.ok(state.vocalSamples.every(value => value === 0));
  assert.ok(state.otherBands.every(value => value === 0));
});
test('seeks clear events without backlog, paused time freezes propagation and histories are bounded', () => {
  const state = createGta6AudioState(), src = source('bass', 0);
  updateGta6Audio(state, [src.voice], 0, true); src.control.amplitude = .3;
  updateGta6Audio(state, [src.voice], .1, true);
  assert.equal(state.bassHits.count, 1);
  const frozen = state.effectTime;
  updateGta6Audio(state, [src.voice], .2, false); assert.equal(state.effectTime, frozen);
  updateGta6Audio(state, [src.voice], .2, false); assert.equal(state.effectTime, frozen);
  updateGta6Audio(state, [src.voice], 20, true); assert.equal(state.bassHits.count, 0);
  updateGta6Audio(state, [src.voice], 2, true); assert.equal(state.bassHits.count, 0);
  for (let i = 1; i < 500; i++) {
    src.control.amplitude = i % 2 ? 0 : .3;
    updateGta6Audio(state, [src.voice], 2 + i * .15, true); assert.ok(state.bassHits.count <= 8);
  }
});

test('narrow notes remain prominent in low and high bands without density normalization', () => {
  const measure = (hz: number, band: number) => {
    const { voice } = source('other');
    voice.analyser.getByteFrequencyData = (data: Uint8Array) => {
      data.fill(0); data[Math.round(hz * voice.analyser.fftSize / 48000)] = 220;
    };
    return updateGta6Audio(createGta6AudioState(), [voice], 0, true).otherBands[band];
  };
  const low = measure(180, 0), high = measure(7000, 4);
  assert.ok(high > .25, 'isolated high notes produce a clearly visible column');
  assert.ok(high > low * .7, 'wide high bands do not dilute narrow notes away');
});


test('quiet separation bleed stays below one percent while normal notes retain contrast', () => {
  const measure = (amplitude: number) => updateGta6Audio(createGta6AudioState(), [source('vocals', amplitude).voice], 0, true).levels.vocals;
  assert.ok(measure(.003) < .01);
  assert.ok(measure(.14) > measure(.07) * 1.7);
  assert.ok(measure(.14) < .6);
});

test('envelope timing is refresh-rate independent and natural silence releases smoothly', () => {
  const values = [30, 60, 120].map(fps => {
    const state = createGta6AudioState(), src = source('vocals', 0);
    updateGta6Audio(state, [src.voice], 0, true); src.control.amplitude = .2;
    for (let frame = 1; frame <= fps / 5; frame++) updateGta6Audio(state, [src.voice], frame / fps, true);
    const level = state.levels.vocals;
    src.control.amplitude = 0; updateGta6Audio(state, [src.voice], .2 + 1 / fps, true);
    assert.ok(state.levels.vocals > 0 && state.levels.vocals < level);
    return level;
  });
  values.forEach(value => assert.ok(Math.abs(value - values[0]) < 1e-10));
});

test('vocal phrase history advances, freezes on pause, and clears on mute and seek', () => {
  const state = createGta6AudioState(), src = source('vocals', .2);
  for (let frame = 0; frame <= 60; frame++) updateGta6Audio(state, [src.voice], frame / 60, true);
  assert.ok(gta6VocalPhrase(state, .5) > .4);
  const history = state.vocalHistory.slice(), level = state.levels.vocals;
  src.control.amplitude = 0; updateGta6Audio(state, [src.voice], 1, false);
  assert.deepEqual(state.vocalHistory, history); assert.equal(state.levels.vocals, level);
  src.voice.audible = false; updateGta6Audio(state, [src.voice], 1, false);
  assert.ok(state.vocalHistory.every(value => value === 0)); assert.equal(state.levels.vocals, 0);
  src.voice.audible = true; src.control.amplitude = .2;
  updateGta6Audio(state, [src.voice], 10, true);
  assert.equal(gta6VocalPhrase(state, 1), 0);
});
