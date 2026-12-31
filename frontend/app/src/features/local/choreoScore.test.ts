import assert from 'node:assert/strict';
import test from 'node:test';
import { deckHead, fixture, lighting, sideHead, vocalHead } from '../stems/player/visuals/choreo/motion';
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
    { power: NaN }, { power: 1.1 }, { reach: -.1 }, { reach: 1.1 }, { pan: -2 }, { hit: 'false' },
    { shutters: '3' }, { shutters: [0] }, { shutters: [1, 1] }, { shutters: [2] },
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
  const cue = cueAt(piece, 120.8);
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

test('rig moves and line cues must be ordered and name real poses', () => {
  for (const moves of [[], [1], [[0, 'rail'], [0, 'gate']], [[2, 'ceiling'], [1, 'vault']], [[0, 'constructor']]]) {
    assert.throws(() => compileScore({ ...data, moves }), /rig move/);
  }
  for (const lines of [[0, NaN], [-1], [3, 2], [1, 1]]) assert.throws(() => compileScore({ ...data, lines }), /vocal/);
  assert.throws(() => compileScore({ ...data, figures: [{ ...first, rig: 1.2 }] }), /figure 1/);
});

test('winches move slowly across cue cuts, ignore the mix and hold still during the break', () => {
  const dt = .05;
  for (let b = -3; b <= 3; b++) {
    let last = fixture(lighting(cueAt(piece, 0), quiet), b, 0);
    let min = Infinity, max = -Infinity;
    for (let t = dt; t <= piece.duration; t += dt) {
      const state = lighting(cueAt(piece, t), quiet);
      const head = fixture(state, b, 0);
      const lit = fixture(lighting(state.cue, full), b, 2);
      assert.equal(head.y, lit.y);
      assert.equal(head.tilt, lit.tilt);
      assert.ok(Math.abs(head.y - last.y) < 65 * dt, `height at ${t}`);
      assert.ok(Math.abs(head.tilt - last.tilt) < .26 * dt, `tilt at ${t}`);
      min = Math.min(min, head.y);
      max = Math.max(max, head.y);
      last = head;
    }
    assert.ok(max - min >= 175);
    for (const t of [175.5, 178, 181.5]) assert.equal(fixture(lighting(cueAt(piece, t), full), b, 0).y, 320);
  }
});

test('fixed heads swivel while a pickup flashes the shutters without moving the truss', () => {
  const a = lighting(cueAt(piece, 214.37), full);
  const b = lighting(cueAt(piece, 217.2), full);
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
    const left = sideHead(a, side, i), right = sideHead(b, side, i);
    assert.deepEqual([left.x, left.y], [right.x, right.y]);
    assert.notEqual(left.aim, right.aim);
  }
  const drums = { ...quiet, drums: .25 };
  const cue = cueAt(piece, piece.downbeat + 80.25 * piece.beat);
  const hit = lighting(cue, drums, { attack: .6, phrase: 0 });
  const rest = lighting(cue, drums, { attack: 0, phrase: 0 });
  assert.ok(hit.strike > .9 && rest.strike < .1);
  assert.equal(fixture(hit, 0, 0).y, fixture(rest, 0, 0).y);
  assert.ok(fixture(hit, 0, 0).strip > fixture(rest, 0, 0).strip + .7);
});

test('the singer alone controls the center fan, including the exposed last line', () => {
  const at = (time: number, vocals: number, phrase = .56) =>
    lighting(cueAt(piece, time), { ...full, vocals }, { attack: .5, phrase });
  for (const t of [11.8, 65, 178, 216.9, 230.25]) {
    const silent = at(t, 0), singing = at(t, .76);
    assert.ok(vocalHead(singing, 0).strength > .5);
    for (let i = -6; i <= 6; i++) {
      assert.equal(vocalHead(silent, i).strength, 0);
      if (t === 216.9) assert.ok(vocalHead(singing, i).strength > .5);
      if (t === 11.8 || t === 178 || t === 230.25) {
        if (i !== 0) assert.equal(vocalHead(singing, i).strength, 0);
      }
      assert.equal(vocalHead(singing, i).x, vocalHead(silent, i).x);
    }
    if (t === 11.8) assert.equal(vocalHead(singing, 0).y, vocalHead(at(t, .76, .1), 0).y);
    else assert.ok(vocalHead(singing, 3).y < vocalHead(at(t, .76, .1), 3).y - 290);
  }
  assert.ok(vocalHead(at(10.59, 1), 0).aim < 0 && vocalHead(at(14.65, 1), 0).aim > 0);
  const coda = at(230.25, 1);
  assert.equal(coda.rig, 0);
  assert.equal(sideHead(coda, 1, 2).strength, 0);
  assert.equal(fixture(coda, 0, 1).strength, 0);
  assert.equal(vocalHead(at(piece.duration, 1), 0).strength, 0);
});

test('successive lines open and gather the vocal fan even over sustained backing vocals', () => {
  const line = (t: number) => lighting(cueAt(piece, t), full);
  const spread = (t: number) => vocalHead(line(t), 6).aim - vocalHead(line(t), -6).aim;
  const [start, end] = directions.lines.slice(-3, -1);
  const middle = (start + end) / 2;
  assert.ok(spread(middle) > spread(start) + .15);
  assert.ok(spread(middle) > spread(end) + .15);
  assert.ok(vocalHead(line(middle), 0).strength > vocalHead(line(end), 0).strength);
});

test('the opening fill gives six distinct flashes even with extra drum attacks or slow rendering', () => {
  const hits = [14, 14.25, 14.75, 15, 15.5, 15.75].map(b => piece.downbeat + b * piece.beat);
  const light = (time: number, drums = 1) =>
    lighting(cueAt(piece, time), { ...full, drums }, { attack: 1, phrase: 1 });
  for (const t of hits) {
    const peak = fixture(light(t), 0, 0);
    assert.ok(peak.strength > .98 && peak.strip > .7);
    assert.equal(light(t + .04, .3).strike, 1);
    assert.equal(light(t + .11).strike, 0);
    assert.equal(light(t - .01).strike, 0);
    assert.equal(light(t, 0).strike, 0);
  }
  for (const fps of [24, 30, 60, 120]) {
    const flashes: number[] = [];
    let bright = false;
    for (let t = 9; t < 11; t += 1 / fps) {
      const on = fixture(light(t), 0, 0).strength > .65;
      if (on && !bright) flashes.push(t);
      bright = on;
    }
    assert.equal(flashes.length, 6);
    flashes.forEach((time, i) => assert.ok(Math.abs(time - hits[i]) <= 1 / fps));
  }
});

test('only the center bar and one vocal light can wake before the end of the opening phrase', () => {
  for (let t = 0; t < piece.figures[12].start; t += .025) {
    const s = lighting(cueAt(piece, t), full);
    assert.equal(s.wings + s.wash + s.climax, 0);
    assert.ok(Math.abs(vocalHead(s, 0).aim) <= .015);
    for (let j = -12; j <= 12; j++) {
      const deck = deckHead(s, j);
      assert.equal(deck.back + deck.lip + deck.water, 0);
      if (Math.abs(j) <= 6 && (j || t < piece.figures[4].start)) assert.equal(vocalHead(s, j).strength, 0);
    }
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) assert.equal(sideHead(s, side, i).strength, 0);
    for (let b = -3; b <= 3; b++) for (let i = -2; i <= 2; i++) {
      const head = fixture(s, b, i);
      assert.equal(head.y, 194);
      assert.equal(head.tilt, 0);
      if (b || Math.abs(i) > (t < piece.figures[8].start ? 0 : 1)) {
        assert.equal(head.strength + head.strip, 0);
      } else assert.ok(Math.abs(head.aim - head.x) <= .0061);
    }
  }
  const cue = cueAt(piece, 2);
  assert.ok(Math.abs(fixture(lighting(cue, full), 0, 0).strength - fixture(lighting(cue, quiet), 0, 0).strength) < .01);
});

test('successive choruses widen, with a contraction before the only full-stage release', () => {
  const count = (t: number) => {
    const s = lighting(cueAt(piece, t), full);
    let roof = 0, towers = 0, vocals = 0;
    for (let b = -3; b <= 3; b++) for (let i = -2; i <= 2; i++) {
      if (fixture(s, b, i).strength > 0) roof++;
    }
    for (const side of [-1, 1]) for (let j = 0; j < 5; j++) if (sideHead(s, side, j).strength) towers++;
    for (let i = -6; i <= 6; i++) if (vocalHead(s, i).strength) vocals++;
    return [roof, towers, vocals];
  };
  assert.deepEqual(count(2), [1, 0, 0]);
  assert.deepEqual(count(7.7), [1, 0, 0]);
  assert.deepEqual(count(12), [1, 0, 1]);
  assert.deepEqual(count(25), [3, 0, 1]);
  assert.deepEqual(count(53), [21, 0, 7]);
  assert.deepEqual(count(121), [31, 4, 11]);
  assert.deepEqual(count(211.9), [5, 0, 1]);
  assert.deepEqual(count(217), [35, 10, 13]);
  assert.deepEqual(count(230), [0, 0, 1]);
  for (const f of piece.figures) {
    if (f.reach > .9) assert.ok(f.start >= 214 && f.start < 219);
  }
});
