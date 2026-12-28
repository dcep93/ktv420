import assert from 'node:assert/strict';
import test from 'node:test';
import { ensemble, lead } from '../stems/player/visuals/choreo/motion';
import paperWings from '../stems/player/visuals/choreo/paper-wings.json';
import { compileScore, cueAt } from '../stems/player/visuals/choreo/score';

const first = {
  name: 'Entrance', duration: .1, cast: 'solo', set: 'lake', light: 'dawn',
  camera: [0, 10, 8], action: { move: 'glide', to: [0, 1, 0], yaw: 0 },
};
const score = compileScore({ figures: [
  first,
  { ...first, name: 'Turn', duration: .2, camera: [60, 30, 12], cast: 'duet',
    action: { move: 'spin', to: [2, 0, 1], yaw: 60, size: -1 } },
  { ...first, name: 'Cut', duration: .4, camera: [-40, 20, 10], cut: true },
] });
const quiet = { vocals: 0, drums: 0, bass: 0, other: 0 };
const full = { vocals: 1, drums: 1, bass: 1, other: 1 };

test('score edits reject missing figures and identify the bad entry by its one-based number', () => {
  for (const data of [null, [], {}, { figures: [] }, { figures: first }]) {
    assert.throws(() => compileScore(data));
  }
  for (const edit of [
    { response: { vocals: -1 } }, { response: { drums: 100 } }, { name: '  ' }, { duration: 0 }, { duration: -1 }, { duration: '2' }, { duration: Infinity },
    { action: null }, { action: { ...first.action, move: 'typo' } },
    { action: { ...first.action, to: [1, 2] } }, { action: { ...first.action, to: [0, NaN, 0] } },
    { action: { ...first.action, yaw: Infinity } }, { action: { ...first.action, size: 3 } },
    { cast: 'typo' }, { set: 'typo' }, { light: 'typo' }, { cut: 'false' },
    { camera: [0, 90, 10] }, { camera: [0, 0, 0] },
  ]) {
    assert.throws(() => compileScore({ figures: [first, { ...first, ...edit }] }), /Choreo figure 2:/);
  }
});

test('fractional cues switch at exact boundaries and a camera cut preserves the lead pose', () => {
  assert.deepEqual(score.figures.map(f => f.start), [0, .1, .3]);
  assert.equal(score.duration, .7);
  assert.equal(score.figures[0].action.size, 1);
  assert.deepEqual(cueAt(score, .1).camera, first.camera);
  assert.deepEqual(cueAt(score, .2).camera, [30, 20, 10]);
  const before = cueAt(score, .3 - 1e-9), cut = cueAt(score, .3);
  assert.equal(before.figure, score.figures[1]);
  assert.equal(cut.previous, before.figure);
  assert.equal(cut.figure, score.figures[2]);
  assert.equal(cut.u, 0);
  assert.deepEqual(cut.camera, cut.figure.camera);
  const a = lead(before, quiet), b = lead(cut, quiet);
  assert.ok(a.center.every((x, i) => Math.abs(x - b.center[i]) < 1e-6));
});

test('seeking in either direction reconstructs the same pose and clamps to the recording', () => {
  const pose = (time: number) => {
    const cue = cueAt(score, time);
    return ensemble(cue, lead(cue, full), full);
  };
  const middle = pose(.23);
  assert.equal(middle.length, 2);
  assert.deepEqual(pose(100), pose(score.duration));
  assert.deepEqual(pose(-1), pose(0));
  assert.deepEqual(pose(NaN), pose(0));
  assert.deepEqual(pose(.23), middle);
});

test('vocals animate the lead and the accompaniment moves the partner independently', () => {
  const cue = cueAt(score, .23), accompaniment = { ...quiet, other: 1 };
  const hero = lead(cue, quiet);
  assert.notDeepEqual(lead(cue, { ...quiet, vocals: 1 }), hero);
  assert.deepEqual(lead(cue, accompaniment), hero);
  const pair = ensemble(cue, hero, quiet);
  assert.notDeepEqual(ensemble(cue, hero, accompaniment)[1], pair[1]);
});

test('Paper Wings spans the demo with distinct named figures and varied staging', () => {
  const { figures, duration } = compileScore(paperWings);
  assert.equal(duration, 235.8);
  // Leave room to recut individual shots without snapshotting the choreography.
  assert.ok(figures.length >= 90);
  assert.equal(new Set(figures.map(f => f.name.trim())).size, figures.length);
  assert.ok(new Set(figures.map(f => f.set)).size >= 5);
  assert.ok(new Set(figures.map(f => f.cast)).size >= 7);
});

test('every Paper Wings transition has finite camera and dancer coordinates at both stem extremes', () => {
  const piece = compileScore(paperWings);
  for (const figure of piece.figures) {
    for (const fraction of [0, .25, .5, .75, .999]) {
      const cue = cueAt(piece, figure.start + fraction * figure.duration);
      assert.equal(cue.figure, figure);
      assert.ok(cue.camera.every(Number.isFinite), figure.name);
      for (const levels of [quiet, full]) {
        const dancers = ensemble(cue, lead(cue, levels), levels);
        assert.ok(dancers.length > 0, figure.name);
        for (const d of dancers) {
          assert.ok([...d.center, d.yaw, d.pitch, d.roll, d.wing, d.scale, d.opacity].every(Number.isFinite), figure.name);
          assert.ok(d.scale > 0 && d.opacity >= 0 && d.opacity <= 1, figure.name);
        }
      }
    }
  }
});
