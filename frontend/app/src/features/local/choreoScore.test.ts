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
