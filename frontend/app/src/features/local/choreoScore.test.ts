import assert from 'node:assert/strict';
import test from 'node:test';
import { ensemble, lead, type Dancer } from '../stems/player/visuals/choreo/motion';
import directions from '../stems/player/visuals/choreo/out-of-the-woods.json';
import { arms, compileScore, cueAt, moves, type Vector } from '../stems/player/visuals/choreo/score';

const first = {
  name: 'Entrance', duration: .1, cast: 'solo', set: 'lake', light: 'dawn',
  camera: [0, 10, 8], action: { move: 'step', arms: 'swing', to: [0, 0], yaw: 0, cycles: 1 },
};
const score = compileScore({ figures: [
  first,
  { ...first, name: 'Turn', duration: .2, camera: [60, 30, 12], cast: 'duet',
    action: { move: 'spin', arms: 'reach', to: [2, 1], yaw: 60, cycles: 1, mirror: true } },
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
    { action: { ...first.action, arms: 'typo' } }, { action: { ...first.action, mirror: 1 } },
    { action: { ...first.action, cycles: 0 } }, { action: { ...first.action, cycles: Infinity } },
    { action: { ...first.action, to: [1, 0, 2] } }, { action: { ...first.action, to: [0, NaN] } },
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
  assert.deepEqual(b.origin, [2, 0, 1]);
  assert.ok(distance(a.head, b.head) < 1e-6);
  for (const [i, side] of a.sides.entries()) {
    assert.ok(distance(side.arm.end, b.sides[i].arm.end) < 1e-6);
    assert.ok(distance(side.leg.end, b.sides[i].leg.end) < 1e-6);
  }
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

test('Afterglow spans the demo with varied, skin-independent directions', () => {
  assert.deepEqual(Object.keys(directions), ['figures']);
  assert.doesNotMatch(JSON.stringify(directions), /"(?:skins?|costumes?)":/i);
  const { figures, duration } = compileScore(directions);
  assert.equal(duration, 235.8);
  // Leave room to recut individual shots without snapshotting the choreography.
  assert.ok(figures.length >= 90);
  assert.equal(new Set(figures.map(f => f.name.trim())).size, figures.length);
  assert.ok(new Set(figures.map(f => f.action.move + '/' + f.action.arms)).size >= 50);
  assert.ok(new Set(figures.map(f => f.set)).size >= 5);
  assert.ok(new Set(figures.map(f => f.cast)).size >= 7);
});

function distance(a: Vector, b: Vector) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function checkRig(dancer: Dancer, name: string) {
  const { origin, pelvis, chest, head, waist, torso, gaze, opacity, sides } = dancer;
  assert.ok([...origin, ...pelvis, ...chest, ...head].every(Number.isFinite), name);
  assert.ok(opacity >= 0 && opacity <= 1, name);
  assert.equal(sides.length, 2, name);
  for (const frame of [waist, torso, gaze, ...sides.map(side => side.shoe)]) {
    assert.ok([...frame.x, ...frame.y, ...frame.z].every(Number.isFinite), name);
  }
  for (const { arm, leg } of sides) {
    // These checks also reject non-finite coordinates in any joint.
    assert.ok(Math.abs(distance(arm.start, arm.joint) - .55) < 1e-6, name);
    assert.ok(Math.abs(distance(arm.joint, arm.end) - .53) < 1e-6, name);
    assert.ok(Math.abs(distance(leg.start, leg.joint) - .94) < 1e-6, name);
    assert.ok(Math.abs(distance(leg.joint, leg.end) - .95) < 1e-6, name);
    assert.ok(leg.end[1] >= 0, name);
  }
}

test('editing an arm gesture changes the hands without changing the footwork', () => {
  const perform = (gesture: string) => {
    const action = { ...first.action, move: 'running-man', arms: gesture };
    const sample = compileScore({ figures: [{ ...first, action, duration: 1 }] });
    return lead(cueAt(sample, .35), quiet).sides;
  };
  const pumps = perform('pump'), claps = perform('clap');
  for (const [i, side] of pumps.entries()) {
    assert.deepEqual(side.leg, claps[i].leg);
    assert.notDeepEqual(side.arm.end, claps[i].arm.end);
  }
});

test('every footwork and arm combination preserves limb lengths, including mirrored poses', () => {
  for (const move of moves) for (const gesture of arms) {
    const name = move + '/' + gesture;
    for (const mirror of [false, true]) {
      const action = { ...first.action, move, arms: gesture, mirror };
      const sample = compileScore({ figures: [{ ...first, name, action, duration: 1 }] });
      for (const time of [.18, .37, .62, .83]) checkRig(lead(cueAt(sample, time), full), name);
    }
  }
});

test('every Afterglow transition has a finite camera and articulated cast at both stem extremes', () => {
  const piece = compileScore(directions);
  for (const figure of piece.figures) {
    for (const fraction of [0, .25, .5, .75, .999]) {
      const cue = cueAt(piece, figure.start + fraction * figure.duration);
      assert.equal(cue.figure, figure);
      assert.ok(cue.camera.every(Number.isFinite), figure.name);
      for (const levels of [quiet, full]) {
        const dancers = ensemble(cue, lead(cue, levels), levels);
        assert.ok(dancers.length > 0, figure.name);
        for (const dancer of dancers) checkRig(dancer, figure.name);
      }
    }
  }
});
