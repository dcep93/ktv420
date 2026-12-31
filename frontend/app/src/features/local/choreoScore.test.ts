import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture, lighting } from '../stems/player/visuals/choreo/motion';
import directions from '../stems/player/visuals/choreo/out-of-the-woods.json';
import { compileScore, cueAt, patterns } from '../stems/player/visuals/choreo/score';

const first = { name: 'Entrance', duration: .1, pattern: 'duet', color: 'polar', power: .3 };
const data = { bpm: 100, downbeat: 0, figures: [
  first,
  { ...first, name: 'Turn', duration: .2, pattern: 'sweep', pan: .6 },
  { ...first, name: 'Strike', duration: .4, power: 1, hit: true },
] };
const score = compileScore(data);
const piece = compileScore(directions);
const quiet = { vocals: 0, drums: 0, bass: 0, other: 0 };
const full = { vocals: 1, drums: 1, bass: 1, other: 1 };

test('score edits reject bad clocks and identify each invalid lighting cue', () => {
  for (const invalid of [null, [], {}, { ...data, figures: [] }, { ...data, figures: first },
    { ...data, bpm: 0 }, { ...data, downbeat: Infinity }]) assert.throws(() => compileScore(invalid));
  for (const edit of [
    { response: { vocals: -1 } }, { response: { drums: 100 } }, { name: '  ' }, { duration: 0 },
    { duration: -1 }, { duration: '2' }, { duration: Infinity }, { pattern: 'typo' }, { color: 'constructor' },
    { power: NaN }, { power: 1.1 }, { pan: -2 }, { hit: 'false' },
  ]) {
    assert.throws(() => compileScore({ ...data, figures: [first, { ...first, ...edit }] }), /Choreo figure 2:/);
  }
});

test('a hit switches intensity on the exact boundary without teleporting the rig', () => {
  assert.deepEqual(score.figures.map(f => f.start), [0, .1, .3]);
  assert.equal(score.duration, .7);
  const before = lighting(cueAt(score, .3 - 1e-9), quiet), cut = lighting(cueAt(score, .3), quiet);
  assert.equal(before.cue.figure, score.figures[1]);
  assert.equal(cut.cue.previous, before.cue.figure);
  assert.equal(cut.cue.figure, score.figures[2]);
  assert.equal(cut.cue.u, 0);
  assert.equal(before.power, .3);
  assert.equal(cut.power, 1);
  const a = fixture(before, 1, 1), b = fixture(cut, 1, 1);
  for (const key of ['x', 'y', 'tilt', 'aim', 'width'] as const) assert.ok(Math.abs(a[key] - b[key]) < 1e-6);
});

test('the cue, motor positions and light levels reconstruct after seeking in either direction', () => {
  const frame = (t: number) => fixture(lighting(cueAt(piece, t), full), -2, 2);
  const middle = frame(84.23);
  assert.deepEqual(frame(300), frame(piece.duration));
  assert.deepEqual(frame(-1), frame(0));
  assert.deepEqual(frame(NaN), frame(0));
  assert.deepEqual(frame(84.23), middle);
});

test('stems drive distinct gestures and an explicit zero gain removes an accent', () => {
  const cue = cueAt(piece, 54);
  const off = lighting(cue, quiet);
  const voice = lighting(cue, { ...quiet, vocals: 1 });
  const band = lighting(cue, { ...quiet, other: 1 });
  assert.ok(fixture(voice, 0, 1).strength > fixture(off, 0, 1).strength);
  assert.ok(fixture(band, 3, 1).strength > fixture(off, 3, 1).strength);
  assert.ok(lighting(cue, { ...quiet, bass: 1 }).bass > 0);
  assert.ok(lighting(cue, { ...quiet, drums: 1 }).strike > 0);
  const muted = compileScore({ ...data, figures: [{ ...first, response: quiet }] });
  assert.deepEqual(lighting(cueAt(muted, .03), full), lighting(cueAt(muted, .03), quiet));
});

test('Afterglow stays on its source grid and saves the widest release for the final chorus', () => {
  const { figures, duration } = piece;
  assert.equal(duration, 235.8);
  assert.equal(figures.length, 100);
  assert.equal(new Set(figures.map(f => f.name)).size, figures.length);
  assert.deepEqual(new Set(figures.map(f => f.pattern)), new Set(patterns));
  for (const f of figures.slice(1)) {
    const beat = cueAt(piece, f.start).beat;
    assert.ok(Math.abs(beat - Math.round(beat)) < .003, f.name);
  }
  const power = (t: number) => lighting(cueAt(piece, t), quiet).power;
  assert.ok(power(52.434) > power(51) && power(120.26) > power(52.434));
  assert.ok(power(176) < .15 && power(188.086) > power(120.26));
  assert.ok(figures.filter(f => f.power > .9).every(f => f.start > duration * .9));
  assert.equal(power(216.782), 1);
  assert.equal(power(duration), 0);
});

test('the whole rig stays finite across every transition at both stem extremes', () => {
  for (const f of piece.figures) for (const fraction of [0, .25, .5, .75, .999]) {
    const cue = cueAt(piece, f.start + fraction * f.duration);
    assert.equal(cue.figure, f);
    for (const levels of [quiet, full]) {
      const state = lighting(cue, levels);
      for (let b = -3; b <= 3; b++) for (let i = -2; i <= 2; i++) {
        const head = fixture(state, b, i);
        assert.ok(Object.values(head).every(Number.isFinite), f.name);
        assert.ok(head.width > 0 && head.strength >= 0 && head.y > 0 && head.y < 788, f.name);
      }
    }
  }
});

test('a rig-only score is valid and malformed duet channels identify the bad row', () => {
  assert.equal(score.duet, undefined);
  const valid = directions.duet;
  for (const duet of [
    { ...valid, paths: [] }, { ...valid, levels: null }, { ...valid, reprise: NaN },
    { ...valid, paths: [[1, 0, 0, 0, 1], [1, 0, 0, 0, 1]] },
    { ...valid, levels: [[0, 1, 1, 1, 0], [1, -1, 1, 1, 0]] },
    { ...valid, paths: [[0, 0, 12, 0, 18], [1, 55, 24, 5, 50]] },
  ]) assert.throws(() => compileScore({ ...data, duet }), /duet/);
  assert.throws(() => compileScore({ ...data, figures: [{ ...first, pursuit: 2 }] }), /figure 1/);
});

test('both paths and all dimmers hit their marks without overshooting on fractional beats', () => {
  const duet = piece.duet!;
  for (const [key, sample] of [['paths', duet.position], ['levels', duet.exposure]] as const) {
    const points = directions.duet[key];
    for (let i = 1; i < points.length; i++) {
      const [start, ...a] = points[i - 1], [end, ...b] = points[i];
      assert.deepEqual(sample(start), a);
      for (let j = 1; j < 20; j++) {
        const value = sample(start + (end - start) * j / 20);
        for (let k = 0; k < 4; k++) {
          assert.ok(value[k] >= Math.min(a[k], b[k]) - 1e-8 && value[k] <= Math.max(a[k], b[k]) + 1e-8,
            `${key} channel ${k} between beats ${start} and ${end}`);
        }
      }
    }
  }
});

test('the solo returns in the dark, holds still, and ends in unison on the vocal cut', () => {
  const { position, exposure, reprise } = piece.duet!;
  for (const beat of [1, 2, 3, 4, 5.5, 6, 7, 8, 8.5]) {
    assert.deepEqual(position(beat).slice(0, 2), position(270 + beat).slice(0, 2));
    assert.equal(exposure(beat)[1], 0);
  }
  assert.deepEqual(position(280), position(280.5));
  assert.deepEqual(position(280), position(281));
  assert.equal(exposure(280)[2], 0);
  assert.ok(reprise > 320 && exposure(332)[3] === 1);
  for (let beat = 352; beat < 356; beat += .125) {
    const [ax, ay, bx, by] = position(beat);
    assert.equal(ax, bx);
    assert.equal(ay, by);
    assert.equal(exposure(beat)[2], 0);
  }
  assert.deepEqual(exposure(360), [0, 0, 0, 0]);
});

test('pursuit follows both previous positions and a blacked-out bank parks even under full drums', () => {
  const chase = lighting(cueAt(piece, 171.6), full);
  assert.ok(chase.pursuit > .9);
  assert.deepEqual(chase.quarry, piece.duet!.position(chase.cue.beat - .44));
  const parked = (time: number) => fixture(lighting(cueAt(piece, time), full), -3, 1);
  const a = parked(183.02), b = parked(183.35);
  assert.equal(a.strength, 0);
  assert.deepEqual([a.x, a.y, a.aim, a.tilt], [b.x, b.y, b.aim, b.tilt]);
});
