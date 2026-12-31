import assert from 'node:assert/strict';
import test from 'node:test';
import { deckHead, fixture, fixtureGel, lighting, sideHead, vocalHead } from '../stems/player/visuals/choreo/motion';
import directions from '../stems/player/visuals/choreo/out-of-the-woods.json';
import { compileScore, cueAt, palettes, patterns } from '../stems/player/visuals/choreo/score';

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
    { shutters: '3' }, { shutters: [0] }, { shutters: [1, 1] }, { shutters: [2] }, { bells: 'both' },
    { pulse: -.1 }, { pulse: 1.1 }, { doubleTime: 2 }, { footlights: [1, 1] }, { footlights: [3.5] },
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
  for (const relight of [null, {}, { blackout: 8, left: 7, center: 9, right: 13 }]) {
    assert.throws(() => compileScore({ ...data, relight }), /relight/);
  }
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
  const cue = cueAt(piece, piece.downbeat + 186.25 * piece.beat);
  const hit = lighting(cue, drums, { attack: .6, phrase: 0 });
  const rest = lighting(cue, drums, { attack: 0, phrase: 0 });
  assert.ok(hit.strike > .9 && rest.strike < .1);
  assert.equal(fixture(hit, 0, 0).y, fixture(rest, 0, 0).y);
  assert.ok(fixture(hit, 0, 0).strip > fixture(rest, 0, 0).strip + .7);
});

test('the singer alone controls the center fan, including the exposed last line', () => {
  const at = (time: number, vocals: number, phrase = .56) =>
    lighting(cueAt(piece, time), { ...full, vocals }, { attack: .5, phrase });
  for (const t of [65, 178, 216.9, 230.25]) {
    const silent = at(t, 0), singing = at(t, .76);
    assert.ok(vocalHead(singing, 0).strength > .5);
    for (let i = -6; i <= 6; i++) {
      assert.equal(vocalHead(silent, i).strength, 0);
      if (t === 216.9) assert.ok(vocalHead(singing, i).strength > .5);
      if (t === 178 || t === 230.25) {
        if (i !== 0) assert.equal(vocalHead(singing, i).strength, 0);
      }
      assert.equal(vocalHead(singing, i).x, vocalHead(silent, i).x);
    }
    const soft = vocalHead(at(t, .76, .1), 3);
    if (t === 65) assert.equal(vocalHead(singing, 3).y, soft.y);
    else assert.ok(vocalHead(singing, 3).y < soft.y - 290);
  }
  assert.ok(vocalHead(at(52.59, 1), 0).aim < 0 && vocalHead(at(53.1, 1), 0).aim > 0);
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

test('the stage starts dark and the first vocal downbeat recolors the trio in place', () => {
  for (const t of [0, piece.downbeat - .001]) {
    const s = lighting(cueAt(piece, t), full);
    for (let bank = -3; bank <= 3; bank++) for (let i = -2; i <= 2; i++) {
      const head = fixture(s, bank, i);
      assert.equal(head.strength + head.strip, 0);
    }
  }
  const center = (beat: number) => fixture(lighting(cueAt(piece, piece.downbeat + beat * piece.beat), full), 0, 0);
  assert.ok(center(0).strength > 0);
  assert.equal(center(0).strength * 2, center(1).strength);
  const t = piece.downbeat + 16 * piece.beat;
  const before = lighting(cueAt(piece, t - .001), full), after = lighting(cueAt(piece, t), full);
  assert.equal(before.cue.figure.color, 'polar');
  assert.equal(after.cue.figure.color, 'lilac');
  assert.equal(after.cue.fade, 1);
  const [a, b, c] = [-1, 0, 1].map(i => palettes[after.cue.figure.color][fixtureGel(after, 0, i)]);
  assert.equal(a, c);
  assert.notEqual(a, b);
  for (const i of [-1, 0, 1]) {
    const from = fixture(before, 0, i), to = fixture(after, 0, i);
    assert.equal(from.y, to.y);
    assert.equal(from.strength, to.strength);
    assert.ok(Math.abs(from.aim - to.aim) < .00001);
  }
});

test('the strip marks the blackout, then B, A and C each snap to half and rise for one beat', () => {
  const head = (beat: number, lamp: number, levels = quiet) =>
    fixture(lighting(cueAt(piece, piece.downbeat + beat * piece.beat), levels), 0, lamp);
  assert.ok(head(7.99, 0).strength > 0);
  assert.ok(head(8, 0, full).strip > .08 && head(8, 0, full).strip < .14);
  assert.equal(head(8, 0).strip, 0);
  for (const [lamp, start] of [[0, 9], [-1, 11], [1, 13]]) {
    for (let b = 8; b < start; b += .125) assert.equal(head(b, lamp, full).strength, 0);
    const target = head(start + 1, lamp).strength;
    assert.ok(target > .2);
    for (const [elapsed, expected] of [[0, .5], [.25, .578125], [.5, .75], [.75, .921875], [1, 1]]) {
      assert.ok(Math.abs(head(start + elapsed, lamp).strength / target - expected) < 1e-7);
    }
    assert.equal(head(start - .001, lamp).strength, 0);
  }
});

test('the opening fill and its reprises keep five soft accents and skip the third even at low frame rates', () => {
  const light = (time: number, drums = 1) =>
    lighting(cueAt(piece, time), { ...full, drums }, { attack: 1, phrase: 1 });
  for (const start of [14, 46, 182]) {
    const time = (offset: number) => piece.downbeat + (start + offset) * piece.beat;
    const hits = [0, .25, 1, 1.5, 1.75].map(time);
    assert.equal(light(time(.75)).strike, 0);
    for (const t of hits) {
      const peak = fixture(light(t), 0, 0);
      const lift = peak.strength - fixture(light(t, 0), 0, 0).strength;
      assert.ok(lift > .09 && lift < .14 && peak.strip < .14);
      assert.ok(light(t + .04, .3).strike > .1);
      assert.equal(light(t + .11).strike, 0);
      assert.equal(light(t - .01).strike, 0);
      assert.equal(light(t, 0).strike, 0);
    }
    for (const fps of [24, 30, 60, 120]) {
      const flashes: number[] = [];
      let bright = false;
      for (let t = time(-.4); t < time(2); t += 1 / fps) {
        const on = fixture(light(t), 0, 0).strip > .08;
        if (on && !bright) flashes.push(t);
        bright = on;
      }
      assert.equal(flashes.length, 5);
      flashes.forEach((t, i) => assert.ok(Math.abs(t - hits[i]) <= 1 / fps));
    }
  }
});

test('only the instrumental trio lights up before the end of the opening phrase', () => {
  for (let t = 0; t < piece.figures[12].start; t += .025) {
    const s = lighting(cueAt(piece, t), full);
    assert.equal(s.wings + s.wash + s.climax, 0);
    for (let j = -12; j <= 12; j++) {
      const deck = deckHead(s, j);
      assert.equal(deck.back + deck.lip + deck.water, 0);
      if (Math.abs(j) <= 6) assert.equal(vocalHead(s, j).strength, 0);
    }
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) assert.equal(sideHead(s, side, i).strength, 0);
    for (let b = -3; b <= 3; b++) for (let i = -2; i <= 2; i++) {
      const head = fixture(s, b, i);
      assert.equal(head.y, 194);
      assert.equal(head.tilt, 0);
      if (b || Math.abs(i) > 1) {
        assert.equal(head.strength + head.strip, 0);
      } else assert.ok(Math.abs(head.aim - head.x) <= .0061);
    }
  }
  const cue = cueAt(piece, 12.3);
  const bare = lighting(cue, quiet), bass = lighting(cue, { ...quiet, bass: 1 });
  assert.ok(fixture(bass, 0, 1).strength > fixture(bare, 0, 1).strength);
  assert.ok(fixture(bass, 0, 0).width > fixture(bare, 0, 0).width);
  assert.ok(fixture(lighting(cue, { ...quiet, other: 1 }), 0, 0).width > fixture(bare, 0, 0).width);
  for (const lamp of [-1, 0, 1]) {
    assert.deepEqual(fixture(bare, 0, lamp), fixture(lighting(cue, { ...quiet, vocals: 1 }), 0, lamp));
  }
});

test('only the first two bell phrases light three neighboring lamps, mirrored from inside out', () => {
  const at = (beat: number, other = 1) =>
    lighting(cueAt(piece, piece.downbeat + beat * piece.beat), { ...full, other });
  for (const [start, bank] of [[48, -1], [56, 1]]) {
    for (const [offset, lamp] of [[.5, -bank], [1, 0], [1.5, bank]]) {
      const head = (age: number, other = 1) => fixture(at(start + offset + age, other), bank, lamp);
      assert.equal(head(-.001).strength, 0);
      const target = head(1).strength;
      assert.ok(target > 0 && target < .4);
      assert.ok(Math.abs(head(0).strength - .5 * target) < 1e-8);
      assert.ok(Math.abs(head(.5).strength - .75 * target) < 1e-8);
      assert.equal(head(2.46).strength, 0);
      assert.equal(head(.5, 0).strength, 0);
    }
  }
  for (let beat = 48; beat < 80; beat += .125) {
    const s = at(beat);
    assert.equal(s.strike + s.wings + s.wash, 0);
    assert.equal(vocalHead(s, 0).strength, 0);
    const bank = beat < 52 ? -1 : beat >= 56 && beat < 60 ? 1 : 0;
    for (let b = -3; b <= 3; b++) for (let i = -2; i <= 2; i++) {
      const head = fixture(s, b, i);
      if (beat < 64) assert.equal(head.y, 194);
      if ((b && b !== bank) || Math.abs(i) > 1) assert.equal(head.strength + head.strip, 0);
    }
  }
});

test('the first chorus stays folded left until the asymmetric violet cut on beat two', () => {
  const at = (beat: number) => lighting(cueAt(piece, piece.downbeat + beat * piece.beat), full);
  const center = (beat: number) => fixture(at(beat), 0, 0).y;
  assert.ok(center(94) > center(80) + 200);
  assert.equal(center(94), center(95.5));
  assert.ok(center(105) < center(94) - 200);
  const before = at(104.999), cut = at(105);
  assert.equal(cut.cue.figure.color, 'orchid');
  assert.equal(cut.cue.figure.color, cueAt(piece, 65).figure.color);
  assert.ok(cut.power > before.power + .45);
  assert.ok(fixture(before, 0, 0).aim < -.13);
  assert.ok(fixture(cut, 0, 0).aim > .1);
  assert.ok(fixture(cut, -2, 0).y - fixture(cut, 2, 0).y > 80);
  for (const side of [-1, 1]) {
    const head = (beat: number) => fixture(at(beat), side, side);
    assert.ok(head(104.999).aim < 0);
    assert.ok(Math.abs(head(104.999).aim - head(104.5).aim) < .01);
    assert.ok(head(105).aim * side > .42);
    assert.ok(Math.abs(head(105).aim - head(107.9).aim) < 1e-9);
    assert.equal(fixture(at(104.999), 2 * side, side).strength, 0);
    assert.ok(fixture(cut, 2 * side, side).strength > .3);
  }
});

test('pulsed trusses switch from quarters to growing eighths without steering to extra attacks', () => {
  for (const beat of [94, 95, 96, 113, 114, 115, 116, 117, 118, 119]) {
    const sample = (offset: number, drums = 1, vocals = 1) => {
      const cue = cueAt(piece, piece.downbeat + (beat + offset) * piece.beat);
      return lighting(cue, { ...full, drums, vocals }, { attack: 1, phrase: vocals });
    };
    const s = sample(0), rest = sample(0, 0);
    const lift = fixture(s, 0, 0).strength - fixture(rest, 0, 0).strength;
    assert.ok(lift > .07 && lift < .2);
    if (beat < 112) assert.equal(sample(.5).pulse, 0);
    else {
      assert.ok(sample(.5).pulse >= lift - 1e-6);
      assert.ok(sample(.75).pulse < 1e-6);
    }
    assert.ok(sample(.25).pulse < lift * .4);
    for (const offset of [0, .25, .5, .75]) {
      const state = sample(offset);
      assert.equal(state.strike, 0);
      assert.equal(state.footlights, 0);
      const outer = fixture(state, 1, 0);
      assert.equal(outer.aim, fixture(sample(offset, 0, 0), 1, 0).aim);
      if (beat >= 113) {
        assert.equal(state.cue.figure.color, 'polar');
        assert.ok(outer.aim - fixture(state, -1, 0).aim > .26);
      }
    }
  }
});

test('five vocal footlight punches cross the cut to blue and survive a slow frame rate', () => {
  const time = (beat: number) => piece.downbeat + beat * piece.beat;
  const hits = [110.5, 110.75, 111, 111.5, 112].map(time);
  const at = (t: number, vocals = 1) => lighting(cueAt(piece, t), { ...quiet, vocals });
  for (const t of hits) {
    assert.equal(at(t - .001).footlights, 0);
    assert.equal(at(t).footlights, 1);
    assert.ok(at(t + .04, .25).footlights > .95);
    assert.equal(at(t + .11).footlights, 0);
    assert.equal(at(t, 0).footlights, 0);
  }
  assert.equal(at(time(112)).cue.figure.color, 'polar');
  for (const fps of [24, 30, 60]) {
    const flashes = [];
    let bright = false;
    for (let t = time(108); t < time(114); t += 1 / fps) {
      const on = at(t).footlights > .5;
      if (on && !bright) flashes.push(t);
      bright = on;
    }
    assert.equal(flashes.length, 5);
    flashes.forEach((t, i) => assert.ok(Math.abs(t - hits[i]) <= 1 / fps));
  }
});

test('the verse drops to one bass-led lamp, then its partner crosses from the far bar', () => {
  const at = (t: number) => lighting(cueAt(piece, t), full);
  assert.ok(at(78.4).power > .4);
  const one = at(80);
  assert.equal(one.pulse + one.strike + vocalHead(one, 0).strength, 0);
  assert.ok(fixture(one, -1, 0).strength > fixture(lighting(one.cue, quiet), -1, 0).strength);
  for (const t of [79, 85, 92, 97, 104, 110]) {
    const muted = lighting(cueAt(piece, t), { ...full, vocals: 0 });
    assert.equal(vocalHead(at(t), 0).strength, 0);
    assert.deepEqual(fixture(at(t), -1, 0), fixture(muted, -1, 0));
  }
  assert.ok(fixture(at(87), -1, 0).aim > fixture(at(87), 1, 0).aim);
  assert.ok(fixture(at(97), -1, 0).aim < fixture(at(97), 1, 0).aim);
});

test('word gestures pass to two crossing bars and each lift adds a fan until the drums take over', () => {
  const at = (t: number, vocals = 1) => lighting(cueAt(piece, t), { ...full, vocals });
  const banks = (t: number) => at(t).flight?.fans.map(fan => fan.bank);
  assert.equal(banks(111.7), undefined);
  assert.deepEqual(banks(112.65), [0]);
  assert.ok(fixture(at(112.65), 0, 0).aim < -.19);
  assert.ok(fixture(at(113.65), 0, 0).aim > .19);
  assert.deepEqual(banks(114.04), [-1, 1]);
  assert.ok(fixture(at(114.2), -1, 0).aim < 0);
  assert.ok(fixture(at(115.48), -1, 0).aim > 0);
  for (const [i, time] of [115.99, 117, 117.97].entries()) {
    const bank = 2 * (i - 1);
    assert.equal(fixture(at(time - .001), bank, 0).strength, 0);
    assert.deepEqual(banks(time), [-2, 0, 2].slice(0, i + 1));
    assert.ok(fixture(at(time + .36), bank, 0).aim > fixture(at(time), bank, 0).aim + .16);
    assert.equal(at(time + .3, 0).flight, undefined);
  }
  assert.equal(banks(118.7), undefined);
  assert.equal(at(118.9).strike, 0);
  assert.ok(at(118.96).strike > .1);
  assert.deepEqual(banks(117.4), [-2, 0]);
  for (const edit of [{ pair: 114 }, { lifts: [] }, { pickup: 113 }, { end: 117 }, { gestures: [[112, 2, .1]] }]) {
    assert.throws(() => compileScore({ ...directions, flight: { ...directions.flight, ...edit } }));
  }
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
  assert.deepEqual(count(0), [0, 0, 0]);
  assert.deepEqual(count(2), [1, 0, 0]);
  assert.deepEqual(count(5.5), [0, 0, 0]);
  assert.deepEqual(count(6.5), [1, 0, 0]);
  assert.deepEqual(count(7.7), [2, 0, 0]);
  assert.deepEqual(count(9), [3, 0, 0]);
  assert.deepEqual(count(25), [3, 0, 0]);
  assert.deepEqual(count(32.7), [6, 0, 0]);
  assert.deepEqual(count(37.9), [6, 0, 0]);
  assert.deepEqual(count(51.9), [1, 0, 0]);
  assert.deepEqual(count(53), [7, 0, 0]);
  assert.deepEqual(count(78.4), [13, 0, 0]);
  assert.deepEqual(count(78.53), [1, 0, 0]);
  assert.deepEqual(count(80), [1, 0, 0]);
  assert.deepEqual(count(86), [2, 0, 0]);
  assert.deepEqual(count(91), [4, 0, 0]);
  assert.deepEqual(count(96), [6, 0, 0]);
  assert.deepEqual(count(116.4), [5, 0, 0]);
  assert.deepEqual(count(117.4), [10, 0, 0]);
  assert.deepEqual(count(118.4), [15, 0, 0]);
  assert.deepEqual(count(118.7), [3, 0, 0]);
  assert.deepEqual(count(121), [31, 4, 11]);
  assert.deepEqual(count(211.9), [5, 0, 1]);
  assert.deepEqual(count(217), [35, 10, 13]);
  assert.deepEqual(count(230), [0, 0, 1]);
  for (const f of piece.figures) {
    if (f.reach > .9) assert.ok(f.start >= 214 && f.start < 219);
  }
});
