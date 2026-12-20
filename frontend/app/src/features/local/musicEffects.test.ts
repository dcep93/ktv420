import test from 'node:test';
import assert from 'node:assert/strict';
import { StereoEffects, type EffectControl } from '../stems/player/effects/dsp';
import {
  effectAmountLabel,
  effectPercent,
  normalizedAmount,
  effectIds,
  getDefaultEffectValue,
  type AudioEffectType,
} from '../stems/player/effects/catalog';
import { validSnapshot, parseRecordingText } from './recording';
import { compileExport } from './export/timeline';
import { musicalParameters } from '../stems/player/effects/music';

const control = (id: AudioEffectType, amount: number): EffectControl => ({
  effect: effectIds.indexOf(id),
  amount,
  bypass: 0,
  tempo: 1,
  bpm: 120,
  beats: 0.5,
  tonic: 0,
  minor: 0,
});

test('neutral and signed percentages use the same scale as the slider', () => {
  assert.equal(new Set(effectIds).size, effectIds.length);
  for (const id of effectIds) {
    for (let amount = getDefaultEffectValue(id) ? -100 : 0; amount <= 100; amount++) {
      assert.equal(effectPercent(id, normalizedAmount(id, amount)), amount);
    }
    assert.equal(effectAmountLabel(id, getDefaultEffectValue(id)), '0%');
    if (getDefaultEffectValue(id) === 0.5) {
      assert.equal(effectAmountLabel(id, 0.495), '-1%');
      assert.equal(effectAmountLabel(id, 1), '+100%');
    } else assert.equal(effectAmountLabel(id, 1), '100%');
  }
});

test('octave keeps the energy of a vocal-range phrase throughout both blends', () => {
  for (const rate of [44100, 48000])
    for (const amount of [0, 0.125, 0.25, 0.375, 0.625, 0.75, 0.875, 1]) {
      const dsp = new StereoEffects(rate),
        c = control('octave', amount);
      let dry = 0,
        wet = 0;
      for (let i = 0; i < rate * 2; i++) {
        const phase = (2 * Math.PI * i) / rate;
        const x = 0.12 * Math.sin(phase * 220) + 0.04 * Math.sin(phase * 331) + 0.02 * Math.sin(phase * 660);
        dsp.tick(x, -x, c, i / rate);
        if (i > rate / 2) {
          dry += x * x;
          wet += dsp.left * dsp.left;
        }
      }
      const db = 10 * Math.log10(wet / dry);
      assert.ok(Math.abs(db) < 1.25, `${amount} @ ${rate}: ${db} dB`);
    }
});

test('strong modulation sweeps retain average power and vary in stereo', () => {
  for (const effect of ['flange', 'phaser', 'chorus'] as const) {
    const rate = 44100,
      dsp = new StereoEffects(rate),
      c = control(effect, 1);
    let energy = 0,
      stereo = 0,
      change = 0;
    for (let i = 0; i < rate * 5; i++) {
      const x = 0.1 * Math.sin((2 * Math.PI * i * 733) / rate);
      dsp.tick(x, x, c, i / rate);
      energy += dsp.left ** 2;
      stereo += (dsp.right - dsp.left) ** 2;
      change += (dsp.left - x) ** 2;
    }
    const db = 10 * Math.log10(energy / (rate * 5 * 0.005));
    assert.ok(Math.abs(db) < 2, `${effect}: ${db} dB`);
    assert.ok(stereo > energy * 0.1 && change > energy * 0.5, effect);
  }
});

test('recorded song analysis is optional and bounded', () => {
  const mix = {
    visualizer: 'time-ribbon',
    spotlight: null,
    stems: [
      { name: 'vocals', input: false, volume: 1, mute: false, deafen: false, effect: 'harmonizer', value: 0.9 },
    ],
  };
  assert.ok(validSnapshot({ ...mix, music: { bpm: 92.3, tonic: 4, minor: true } }));
  for (const music of [
    { bpm: NaN, tonic: 4, minor: true },
    { bpm: 92, tonic: 12, minor: true },
    { bpm: 92, tonic: 2 },
  ])
    assert.equal(validSnapshot({ ...mix, music }), false);
});

test('harmonizer places the same scale note a third above or a sixth below', () => {
  const rate = 48000;
  for (const [source, tonic, minor, amount, note] of [
    [60, 0, 0, 1, 64],
    [60, 0, 1, 1, 63],
    [62, 0, 0, 1, 65],
    [62, 2, 0, 1, 66],
    [60, 0, 0, 0, 52], // C4 → E3
    [60, 0, 1, 0, 51], // C4 → E♭3
    [62, 0, 0, 0, 53],
    [64, 0, 0, 0, 55],
    [65, 0, 0, 0, 57],
    [67, 0, 0, 0, 59],
    [71, 0, 0, 0, 62], // B4 → D4 across the scale boundary
  ]) {
    const c = { ...control('harmonizer', amount), tonic, minor },
      dsp = new StereoEffects(rate);
    const omega = (midi: number) => (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / rate;
    let real = 0,
      imag = 0;
    for (let i = 0; i < rate * 2; i++) {
      const x = 0.1 * Math.sin(omega(source) * i);
      dsp.tick(x, 0, c, i / rate);
      if (i >= rate) {
        real += dsp.left * Math.cos(omega(note) * i);
        imag += dsp.left * Math.sin(omega(note) * i);
      }
    }
    const amplitude = (2 * Math.hypot(real, imag)) / rate;
    assert.ok(amplitude > 0.024, `note ${source} to ${note}: ${amplitude}`);
  }
});

test('new effects have audible, repeatable output and release to exact dry', () => {
  for (const id of [
    'bitcrusher',
    'harmonizer',
    'distortion',
    'tape',
    'rotary',
    'freeze',
    'ring-mod',
    'stutter',
  ] as const) {
    const rate = 44100,
      c = control(id, 1),
      a = new StereoEffects(rate),
      b = new StereoEffects(rate);
    let change = 0,
      energy = 0;
    for (let i = 0; i < rate * 2; i++) {
      const t = i / rate,
        x = 0.1 * Math.sin(2 * Math.PI * (440 + 280 * t) * t);
      if (t > 1.5) c.amount = getDefaultEffectValue(id);
      a.tick(x, -x, c, t);
      b.tick(x, -x, c, t);
      assert.equal(a.left, b.left);
      assert.equal(a.right, b.right);
      if (t > 1.95) assert.equal(a.left, x, id);
      if (t > 0.25 && t < 1.5) {
        change += (a.left - x) ** 2;
        energy += a.left ** 2;
      }
    }
    assert.ok(change > 15 && energy > 15, `${id}: ${change},${energy}`);
  }
});

test('Freeze holds through a musical rest, follows the fader, and releases on pause', () => {
  const rate = 48000,
    dsp = new StereoEffects(rate),
    c = control('freeze', 1);
  let held = 0,
    quieter = 0;
  for (let i = 0; i < rate * 2; i++) {
    const t = i / rate;
    c.sourceGain = t < 1 ? 1 : 0.5;
    c.paused = t > 1.5;
    dsp.tick(t < 0.3 ? 0.2 * Math.sin(2 * Math.PI * 200 * t) : 0, 0, c, t);
    if (t > 0.8 && t < 1) held += dsp.left ** 2;
    if (t > 1.2 && t < 1.4) quieter += dsp.left ** 2;
    if (t > 1.6) assert.equal(dsp.left, 0);
  }
  assert.ok(held > 5 && Math.abs(quieter / held - 0.25) < 0.01, `held=${held}, quieter=${quieter}`);
});

test('replay and export retain song timing, transposition and legacy custom intervals', () => {
  const trackId = '0123456789012345678901',
    legacy = { bypass: false, bpm: 80, beats: 2 };
  const song = { bpm: 96, tonic: 10, minor: true };
  for (const effect of ['delay-pedal', 'reverse-echo'] as const) {
    const snapshot = {
      tempo: 1.25,
      pitch: 3,
      music: song,
      visualizer: 'time-ribbon',
      spotlight: null,
      stems: [
        {
          name: 'other',
          input: false,
          volume: 1,
          mute: false,
          deafen: false,
          effect,
          value: 0.8,
          effectSettings: legacy,
        },
      ],
    };
    const recording = parseRecordingText(
      JSON.stringify({
        version: 3,
        name: 'Timing',
        createdAt: '2026-12-12',
        spotifyPath: 'album/' + trackId,
        tracks: [{ id: trackId, title: 'test', duration: 8 }],
        events: [
          { type: 'track', at: 0, position: 0, trackId, snapshot },
          { type: 'play', at: 0, position: 0, trackId },
          { type: 'stop', at: 4, position: 5, trackId },
        ],
      })
    );
    const replay = compileExport(recording).sections[0].events[0].snapshot!;
    const parameters = musicalParameters(effect, replay.music, replay.pitch, replay.stems[0].effectSettings);
    assert.deepEqual(parameters, { bpm: 96, tonic: 1, minor: 1, beats: effect === 'delay-pedal' ? 0.5 : 1 });
    const historic = musicalParameters(effect, undefined, 0, legacy);
    assert.equal(historic.bpm, 80);
    assert.equal(historic.beats, 2);
    const rate = 48000,
      dsp = new StereoEffects(rate),
      c = { ...control(effect, 0.8), ...parameters, tempo: replay.tempo! };
    const impulse = 1200;
    let repeat = -1;
    for (let i = 0; i < rate; i++) {
      dsp.tick(i === impulse ? 0.1 : 0, 0, c, (i / rate) * c.tempo);
      if (i > impulse && Math.abs(dsp.left) > 1e-5) {
        repeat = i;
        break;
      }
    }
    assert.equal(repeat, effect === 'delay-pedal' ? impulse + 12000 : 24000 - 1 - impulse);
  }
});

test('rooms have stereo early reflections, preserve attack and decay below the noise floor', () => {
  for (const rate of [44100, 48000])
    for (const id of ['reverb', 'shimmer-reverb'] as const) {
      const dsp = new StereoEffects(rate),
        c = control(id, 1);
      let early = 0,
        side = 0,
        tail = 0,
        late = 0;
      for (let i = 0; i < rate * 7; i++) {
        const input = i === 0 ? 0.9 : 0;
        dsp.tick(input, input, c, i / rate);
        if (i === 0) assert.ok(dsp.left > 0.65);
        if (i > 0 && i < rate * 0.006) assert.equal(dsp.left, 0);
        if (i > rate * 0.006 && i < rate * 0.029) {
          early += dsp.left ** 2 + dsp.right ** 2;
          side += (dsp.left - dsp.right) ** 2;
        }
        if (i > rate * 0.2 && i < rate * 0.8) tail += dsp.left ** 2 + dsp.right ** 2;
        if (i > rate * 6) late += dsp.left ** 2 + dsp.right ** 2;
        assert.ok(Math.abs(dsp.left) <= 1 && Math.abs(dsp.right) <= 1);
      }
      assert.ok(early > 0.001 && side > 0.001, `${id} early ${early}, side ${side}`);
      assert.ok(tail > 0.001 && late < tail * 0.0001, `${id} tail ${tail}, late ${late}`);
    }
});

test('Echo keeps the first repeat centered and spreads the fading rhythm without channel leakage', () => {
  for (const rate of [44100, 48000]) {
    const dsp = new StereoEffects(rate),
      c = control('delay-pedal', 1);
    let side = 0,
      late = 0;
    for (let i = 0; i < rate * 6; i++) {
      const x = i === 0 ? 0.8 : 0;
      dsp.tick(x, x, c, i / rate);
      if (i === rate / 4) assert.ok(dsp.left > 0.55 && dsp.left === dsp.right);
      if (i > rate / 4 && i < rate / 2) side += (dsp.left - dsp.right) ** 2;
      if (i > rate * 5) late += dsp.left ** 2 + dsp.right ** 2;
    }
    assert.ok(side > 0.001 && late < 1e-6, `side ${side}, late ${late}`);
  }
});

test('Stutter releases on pause and never replays a pre-pause slice after resume', () => {
  const rate = 48000,
    c = control('stutter', 1),
    dsp = new StereoEffects(rate);
  for (let i = 0; i < rate * 0.2; i++) {
    c.paused = i >= 4800 && i < 5200;
    dsp.tick(i < 4800 ? 0.2 : 0, 0, c, Math.min(i, 4800) / rate);
    if (i >= 4800) assert.equal(dsp.left, 0);
  }
});
