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
    { pulse: -.1 }, { pulse: 1.1 }, { doubleTime: 2 }, { footlights: [1, 1] }, { footlights: [3.5] }, { overhead: [0] },
    { holdBeats: -.1 }, { holdBeats: 1 }, { holdBeats: .1, hit: true },
    { colorBeats: 0 }, { colorBeats: 'two' }, { wipe: 'yes' },
    { pairAim: .1 }, { pattern: 'drift', pairAim: -.6 }, { pattern: 'drift', pairAim: NaN },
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

test('only the surprise return breaks the source grid and the widest release comes last', () => {
  const { figures, duration } = piece;
  assert.equal(duration, 235.8);
  assert.equal(figures.length, 100);
  assert.equal(new Set(figures.map(f => f.name)).size, figures.length);
  assert.deepEqual(new Set(figures.map(f => f.pattern)), new Set(patterns));
  for (const f of figures.slice(1)) {
    const beat = cueAt(piece, f.start).beat;
    if (f.name === 'Unfurl') {
      assert.equal(f.start, 213.006);
      assert.ok(beat - Math.round(beat) > .15);
      continue;
    }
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

test('every cue keeps the same beam paths and cone widths across stem solos and mutes', () => {
  const geometry = (s: ReturnType<typeof lighting>) => {
    const path = [s.pan, s.breath, s.floor.power, s.floor.reach, s.climax];
    for (let b = -3; b <= 3; b++) for (let i = -2; i <= 2; i++) {
      const h = fixture(s, b, i);
      path.push(h.x, h.y, h.tilt, h.aim, h.width, h.diffusion, h.fold);
    }
    for (let i = -6; i <= 6; i++) {
      const h = vocalHead(s, i);
      path.push(h.x, h.y, h.aim, h.width);
    }
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {
      const h = sideHead(s, side, i);
      path.push(h.x, h.y, h.aim, h.top);
    }
    for (const fan of s.lasers?.fans ?? []) path.push(fan.bank, fan.aim, fan.width, fan.scan);
    return path;
  };
  const solos = Object.keys(full).map(stem => ({ ...quiet, [stem]: 1 }));
  for (const f of piece.figures) for (const fraction of [0, .35, .85]) {
    const cue = cueAt(piece, f.start + fraction * f.duration);
    const expected = geometry(lighting(cue, quiet, { attack: 0, vocalsEnabled: false }));
    for (const levels of [...solos, full]) {
      const state = lighting(cue, levels, { attack: levels.drums, vocalsEnabled: levels.vocals > 0 });
      assert.deepEqual(geometry(state), expected, f.name);
    }
  }
});

test('rapid syllables change brightness without adding reversals to the 2:12 sweep', () => {
  for (const bank of [0, 2]) {
    let last = 0, direction = 0, turns = 0;
    for (let i = 0; i <= 60; i++) {
      const cue = cueAt(piece, 131.5 + i / 60);
      const dim = fixture(lighting(cue, quiet), bank, 2);
      const bright = fixture(lighting(cue, { ...quiet, vocals: 1, other: 1 }), bank, 2);
      assert.ok(bright.strength > dim.strength);
      const aim = i % 2 ? bright.aim : dim.aim;
      const delta = Math.sign(aim - last);
      if (i && direction && delta !== direction) turns++;
      if (i) direction = delta;
      last = aim;
    }
    assert.equal(turns, 1);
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
  const hit = lighting(cue, drums, { attack: .6 });
  const rest = lighting(cue, drums, { attack: 0 });
  assert.ok(hit.strike > .9 && rest.strike < .1);
  assert.equal(fixture(hit, 0, 0).y, fixture(rest, 0, 0).y);
  assert.ok(fixture(hit, 0, 0).strip > fixture(rest, 0, 0).strip + .7);
});

test('the singer lights the center fan without steering it, including on the exposed last line', () => {
  const at = (time: number, vocals: number) =>
    lighting(cueAt(piece, time), { ...full, vocals }, { attack: .5 });
  for (const t of [65, 178, 216.9, 230.25]) {
    const silent = at(t, 0), singing = at(t, .76);
    assert.ok(vocalHead(singing, 0).strength > .5);
    for (let i = -6; i <= 6; i++) {
      assert.equal(vocalHead(silent, i).strength, 0);
      if (t === 216.9) assert.ok(vocalHead(singing, i).strength > .5);
      if (t === 178 || t === 230.25) {
        if (i !== 0) assert.equal(vocalHead(singing, i).strength, 0);
      }
      assert.deepEqual(vocalHead(silent, i), { ...vocalHead(singing, i), strength: 0 });
    }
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
    lighting(cueAt(piece, time), { ...full, drums }, { attack: 1 });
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
  assert.equal(fixture(bass, 0, 0).width, fixture(bare, 0, 0).width);
  assert.equal(fixture(lighting(cue, { ...quiet, other: 1 }), 0, 0).width, fixture(bare, 0, 0).width);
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

test('only the center gel dissolves, continuously through the three cues from 0:42 to 0:49', () => {
  let prior = 0;
  for (let t = 42.01; t < 49.18; t += .02) {
    const cue = cueAt(piece, t), state = lighting(cue, full);
    assert.equal(cue.gelFrom, 'lilac');
    assert.equal(cue.figure.color, 'seaglass');
    assert.ok(cue.gelFade >= prior && cue.gelFade - prior < .005);
    prior = cue.gelFade;
    for (const i of [-1, 0, 1]) {
      const gel = fixtureGel(state, 0, i);
      assert.equal(palettes[cue.gelFrom][gel] === palettes[cue.figure.color][gel], i !== 0);
      assert.ok(fixture(state, 0, i).strength > 0);
    }
  }
  assert.ok(prior > .999);
});

test('the first chorus sweeps out of the fold late and lands the violet accent on beat two', () => {
  const at = (beat: number) => lighting(cueAt(piece, piece.downbeat + beat * piece.beat), full);
  const center = (beat: number) => fixture(at(beat), 0, 0).y;
  assert.ok(center(94) > center(80) + 200);
  assert.equal(center(94), center(95.5));
  assert.ok(center(105) < center(94) - 200);
  const before = at(104.999), cut = at(105);
  assert.equal(cut.cue.figure.color, 'orchid');
  assert.equal(cut.cue.figure.color, cueAt(piece, 65).figure.color);
  assert.ok(cut.power > before.power + .45);
  assert.ok(fixture(at(104.55), 0, 0).aim < -.13);
  assert.ok(Math.abs(fixture(before, 0, 0).aim - fixture(cut, 0, 0).aim) < .001);
  assert.ok(fixture(cut, 0, 0).aim > .1);
  assert.ok(fixture(cut, -2, 0).y - fixture(cut, 2, 0).y > 80);
  for (const side of [-1, 1]) {
    const head = (beat: number) => fixture(at(beat), side, side);
    assert.ok(head(104.55).aim < 0);
    const distance = (t: number) => Math.abs(head(t).aim - head(105).aim);
    assert.ok(distance(104.8) < distance(104.55) * .8);
    assert.ok(distance(104.8) > distance(104.55) * .35);
    assert.ok(distance(104.999) < .001);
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
      return lighting(cue, { ...full, drums, vocals }, { attack: 1 });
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

test('all four floor pickups land before the cut to blue, with the center strip joining on 4.5', () => {
  const time = (beat: number) => piece.downbeat + beat * piece.beat;
  const hits = [110.5, 110.75, 111, 111.5].map(time);
  const at = (t: number, vocals = 1) => lighting(cueAt(piece, t), { ...quiet, vocals });
  for (const t of hits) {
    assert.equal(at(t - .001).footlights, 0);
    assert.equal(at(t).footlights, 1);
    assert.ok(at(t + .04, .25).footlights > .95);
    assert.equal(at(t + .11).footlights, 0);
    assert.equal(at(t, 0).footlights, 0);
  }
  const pickup = time(111.5);
  assert.equal(at(pickup).footlights, 1);
  assert.equal(at(pickup).overhead, 1);
  assert.equal(at(pickup, 0).overhead, 0);
  assert.ok(fixture(at(pickup), 0, 0).strip > fixture(at(pickup, 0), 0, 0).strip + .2);
  assert.equal(at(time(112)).cue.figure.color, 'polar');
  for (const fps of [24, 30, 60]) {
    const flashes = [];
    let bright = false;
    for (let t = time(108); t < time(114); t += 1 / fps) {
      const on = at(t).footlights > .5;
      if (on && !bright) flashes.push(t);
      bright = on;
    }
    assert.equal(flashes.length, hits.length);
    flashes.forEach((t, i) => assert.ok(Math.abs(t - hits[i]) <= 1 / fps));
  }
});

test('the blue eighths come only from above even at maximum drum and vocal levels', () => {
  for (let t = piece.downbeat + 112 * piece.beat; t < 78.521; t += 1 / 120) {
    const state = lighting(cueAt(piece, t), full, { attack: 1 });
    assert.equal(state.footlights + state.wings + state.strike + state.climax, 0, String(t));
    for (let j = -6; j <= 6; j++) assert.equal(vocalHead(state, j).strength, 0);
    for (let j = -12; j <= 12; j++) assert.equal(deckHead(state, j).water, 0);
  }
  assert.ok(lighting(cueAt(piece, piece.downbeat + 112 * piece.beat), full).pulse > .1);
});

test('the blue columns open together on the two downbeats and hold between them', () => {
  const at = (beat: number) => lighting(cueAt(piece, piece.downbeat + beat * piece.beat), full);
  for (let beat = 112; beat < 120; beat += .0625) {
    const s = at(beat);
    let count = 0;
    for (let b = -3; b <= 3; b++) for (let i = -2; i <= 2; i++) {
      if (fixture(s, b, i).strength > 0) count++;
    }
    assert.equal(count, beat < 116 ? 7 : 13, String(beat));
  }
  for (const bank of [-2, 2]) {
    assert.equal(fixture(at(115.999), bank, 0).strength, 0);
    assert.ok(fixture(at(116), bank, 0).strength > .2);
  }
});

test('the verse eases into crossing pairs and stays continuous through both chimes', () => {
  const at = (t: number) => lighting(cueAt(piece, t), full);
  assert.ok(at(78.4).power > .4);
  for (const index of [33, 41, 43, 45]) {
    const time = piece.figures[index].start;
    const before = at(time - .0001), after = at(time);
    for (let bank = -3; bank <= 3; bank++) for (let lamp = -2; lamp <= 2; lamp++) {
      const a = fixture(before, bank, lamp), b = fixture(after, bank, lamp);
      for (const key of ['aim', 'strength', 'strip', 'width'] as const) {
        assert.ok(Math.abs(a[key] - b[key]) < .002, `${time} ${bank}/${lamp} ${key}`);
      }
      if (b.strength) assert.equal(fixtureGel(before, bank, lamp), fixtureGel(after, bank, lamp));
    }
  }
  const beats = (b: number) => at(piece.downbeat + b * piece.beat);
  assert.equal(beats(120.49).power, beats(119.99).power);
  assert.ok(beats(123).power > .2);
  const tail = [120.5,121,121.5,122,122.5,123,123.5,124].map(b => beats(b).pulse);
  assert.ok(tail.every((v,i) => i === 0 || v < tail[i-1]));
  assert.ok(tail.at(-1)! < 1e-6);
  const pair = at(81.14);
  assert.equal(pair.pulse + pair.strike + vocalHead(pair, 0).strength, 0);
  assert.equal(beats(128).strike, 0, 'Keep the crossing beams steady on the 1:23.74 downbeat');
  assert.ok(fixture(pair, -1, 0).strength > fixture(lighting(pair.cue, quiet), -1, 0).strength);
  for (const t of [81, 85, 92, 97, 104, 108.95]) {
    const muted = lighting(cueAt(piece, t), { ...full, vocals: 0 });
    assert.equal(vocalHead(at(t), 0).strength, 0);
    assert.deepEqual(fixture(at(t), -1, 0), fixture(muted, -1, 0));
    assert.ok(at(t).power <= .21);
  }
  assert.ok(fixture(at(87), -1, 0).aim > fixture(at(87), 1, 0).aim);
  assert.ok(fixture(at(97), -1, 0).aim < fixture(at(97), 1, 0).aim);
  assert.deepEqual(piece.figures.slice(33, 50).flatMap(f => f.bells?.bank ?? []), [-2, 2]);
  for (const [t, bank] of [[100.6, -2], [105.8, 2]]) {
    const muted = lighting(cueAt(piece, t), { ...full, other: 0 });
    assert.ok(fixture(at(t), bank, 0).strength > .08);
    assert.equal(fixture(muted, bank, 0).strength, 0);
  }
  assert.equal(fixture(at(111), -3, 0).strength, 0);
  assert.ok(fixture(at(111.7), 1, 0).strength < fixture(at(111), 1, 0).strength);
});

test('four neighbors fade away as the leading pair separates and return as the two beams meet', () => {
  const at = (time: number) => lighting(cueAt(piece, time), full, { attack: 1 });
  const gap = (t: number) => fixture(at(t), 1, 0).aim - fixture(at(t), -1, 0).aim;
  assert.ok(gap(89.93) < 0 && gap(91.6) > .4 && gap(95.48) < 0);
  for (const bank of [-1, 1]) for (const lamp of [-1, 1]) {
    const level = (t: number) => fixture(at(t), bank, lamp).strength;
    assert.ok(level(89.93) > .15 && level(95.48) > .15);
    assert.equal(level(91.6), 0);
    assert.equal(level(93.18), 0);
    let last = level(89.93);
    for (let t = 89.94; t <= 95.48; t += 1 / 60) {
      const state = at(t), current = level(t);
      assert.equal(state.strike, 0);
      assert.ok(state.power <= .18);
      assert.ok(fixture(state, bank, 0).strength > .15);
      assert.ok(Math.abs(current - last) < .012);
      assert.ok(t < 92 ? current <= last + 1e-8 : current >= last - 1e-8);
      last = current;
    }
  }
  assert.ok(fixture(at(90.75), -1, 1).strength < fixture(at(90.75), 1, 1).strength);
  assert.ok(fixture(at(94.3), -1, 1).strength < fixture(at(94.3), 1, 1).strength);
});

test('both verse bars float on small independent arcs before the lens takes the lead', () => {
  const at = (t: number, vocals = 1) => lighting(cueAt(piece, t), { ...full, vocals });
  const x = (t: number, bank: number) => fixture(at(t), bank, 0).x;
  assert.equal(piece.flight!.start, 108);
  assert.equal(at(107.99).sway, undefined);
  assert.equal(at(115.99).sway, undefined);
  // The right bar has already turned while the left is still drifting.
  assert.ok(x(109, -1) > x(108.7, -1) && x(109, 1) < x(108.7, 1));
  for (const bank of [-1, 1]) {
    assert.ok(Math.abs(x(109, bank) - x(108, bank)) > .002);
    assert.ok(x(109, bank) > x(110.4, bank));
    assert.ok(x(112.2, bank) > x(110.4, bank));
    let last = x(108, bank);
    for (let step = 0; step <= 480; step++) {
      const t = 108 + step / 60;
      const head = fixture(at(t), bank, 0), mute = fixture(at(t, 0), bank, 0);
      assert.ok(Math.abs(head.x - bank * .135) < .042);
      assert.ok(Math.abs(head.x - last) < .045 / 60);
      assert.deepEqual([head.x, head.y, head.tilt], [mute.x, mute.y, mute.tilt]);
      assert.ok(Math.abs(fixture(at(t), bank, 2).x - head.x - .048) < 1e-9);
      last = head.x;
    }
  }
  for (const b of [-3, -2, 0, 2, 3]) assert.equal(x(111.3, b), .135 * b);
});

test('the lit verse head glides through eight word accents on the dimmer', () => {
  const at = (t: number, vocals = 1) => lighting(cueAt(piece, t), { ...full, vocals });
  const head = (t: number, bank = -1) => fixture(at(t), bank, 0);
  const slope = (t: number, bank = -1) => {
    const h = head(t, bank);
    return (766 - h.y) / (h.aim - h.x);
  };
  let last = head(109);
  for (let t = 109; t < 112.42; t += .01) {
    const h = head(t);
    assert.ok(h.strength > .15 && Math.abs(last.strength - h.strength) < .005);
    assert.ok(Math.abs(h.x - last.x) < .002 && Math.abs(h.aim - last.aim) < .005);
    assert.equal(fixtureGel(at(t), -1, 0), 1);
    assert.equal(at(t).cue.figure.color, 'lilac');
    last = h;
  }
  assert.ok(head(112.42).aim > .55 && head(112.42).x < -.13);
  assert.equal(head(114.039, 1).strength, 0);
  const marks = [112.42, 112.78, 113.22, 114.04, 114.37, 114.72, 115.04, 115.53, 115.99];
  assert.deepEqual(piece.flight!.words.map(word => word.time), marks.slice(0, -1));
  for (let i = 1; i < marks.length; i++) {
    const start = marks[i - 1], end = marks[i], mid = (start + end) / 2;
    const b = head(mid);
    assert.ok(b.x < -.13 && b.y < 200 && b.aim > .45 && b.strength > .3);
    assert.equal(b.y, fixture(at(mid, 0), -1, 0).y);
    assert.ok(b.diffusion >= .65 && b.width > 1);
    assert.equal(fixture(at(mid, 0), -1, 0).diffusion, b.diffusion);
    for (const bank of start >= 114.04 ? [-1, 1] : [-1]) {
      const strength = (t: number) => head(t, bank).strength;
      const peak = strength(start + (start === 114.04 && bank === 1 ? .16 : .095));
      assert.ok(peak > strength(start) + .06 && peak > strength(end) + .06, String(start));
      assert.ok(Math.abs(strength(start - .001) - strength(start + .001)) < .002);
    }
    for (const side of [-1, 1]) for (let j = 0; j < 5; j++) assert.equal(sideHead(at(mid), side, j).strength, 0);
  }
  // Each shaft changes direction just once, where the tips touch.
  for (const bank of [-1, 1]) {
    for (const direction of [-1, 1]) {
      let last = slope(114.625, bank);
      for (let t = 114.625 + direction * .01; t > (bank === -1 ? 112.42 : 114.04) && t < 115.99; t += direction * .01) {
        const current = slope(t, bank);
        assert.ok((last - current) * bank > 0, `unexpected reversal on bank ${bank} at ${t}`);
        last = current;
      }
    }
  }
  assert.ok(head(112.42).y - head(114.55).y > 60);
  assert.ok(head(112.42).tilt - head(114.55).tilt > .22);
  assert.ok(head(115.99).y - head(114.55).y > 35);
  const rest = lighting(cueAt(piece, 114.5), quiet, { attack: 0, vocalsEnabled: true });
  assert.ok(fixture(rest, 1, 0).strength > 0);
  assert.equal(fixture(at(114.5, 0), 1, 0).strength, 0);
  assert.equal(fixture(at(114.5, 0), 1, 0).aim, head(114.5, 1).aim);
});

test('the other verse light catches the first at the far tips and banks away before the stack', () => {
  const at = (time: number) => lighting(cueAt(piece, time), full);
  // Sample inside the frame for both portrait and panoramic stage layouts.
  for (const deck of [766, 780, 814]) {
    const projection = (t: number, bank: number, x: number) => {
      const head = fixture(at(t), bank, 0, deck);
      assert.ok(head.strength > .1 && head.aim > .55);
      return head.y + (deck - head.y) * (x - head.x) / (head.aim - head.x);
    };
    const gap = (t: number, x: number) => projection(t, -1, x) - projection(t, 1, x);
    assert.ok(gap(114.22, .45) > 55);
    assert.ok(Math.abs(gap(114.61, .45)) < 7);
    assert.ok(gap(115.55, .45) > 100);
    for (let t = 114.2; t < 115.75; t += .01) {
      assert.ok(gap(t, .25) > 30);
      assert.equal(fixture(at(t), 0, 0).strength, 0);
    }
  }
  assert.equal(fixture(at(115.99), 1, 0).strength, 0);
});

test('each “flying” swells the fixed beams together until the drums return', () => {
  const at = (t: number, vocals = 1) => lighting(cueAt(piece, t), { ...full, vocals });
  const tiers = (t: number) => at(t).flight?.ribbons.map(r => r.bank);
  const swells = [[115.99, 116.37, 117], [117, 117.35, 117.97], [117.97, 118.34, 118.70]];
  for (const [i, [time, peak, end]] of swells.entries()) {
    assert.deepEqual(tiers(time), [-1, 0, 1].slice(0, i + 1));
    for (let bank = -1; bank <= -1 + i; bank++) {
      const strength = (t: number) => fixture(at(t), bank, 0).strength;
      assert.ok(strength(peak) > strength(time) + .1 && strength(peak) > strength(end) + .1);
      assert.ok(strength(end) > .24);
      if (i && bank === i - 1) assert.equal(strength(time), 0);
    }
    // Check the physical truss, the whole cone and its folded edge
    // from the first frame of each entrance until the lamps go dark.
    const start = fixture(at(time), i - 1, 0);
    assert.ok(start.aim > .45 && start.diffusion >= .65);
    for (let t = time; t < 118.88; t += .01) {
      const head = fixture(at(t), i - 1, 0);
      for (const key of ['x', 'y', 'tilt', 'aim', 'width', 'diffusion', 'fold'] as const) {
        assert.ok(Math.abs(head[key] - start[key]) < 1e-10, `${key} moved at ${t}`);
      }
    }
    const muted = at(time + .3, 0);
    assert.equal(muted.flightLevel, 0);
    assert.deepEqual(muted.flight, at(time + .3).flight);
  }
  for (let t = 118.22; t <= 118.701; t += .01) {
    for (const bank of [-1, 0, 1]) {
      const h = fixture(at(t), bank, 0);
      assert.ok(h.strength > .3 && h.diffusion >= .65);
    }
  }
  assert.deepEqual(tiers(118.7), [-1, 0, 1]);
  assert.equal(tiers(118.95), undefined);
  assert.equal(fixture(at(118.9), -1, 0).strength, 0);
  assert.equal(fixture(at(118.96), 0, 0).diffusion, 0);
  assert.equal(at(118.9).strike, 0);
  assert.ok(at(118.96).strike > .1);
  assert.deepEqual(tiers(117.4), [-1, 0]);
  for (const edit of [{ pair: 114 }, { swells: [] }, { pickup: 113 }, { end: 117 }, { release: 118.2 }, { release: 119 },
    { gestures: [[114.04, -1]] }, { gestures: [[114.04, 1.1]] }, { gestures: [[114.04, 0, 0]] }]) {
    assert.throws(() => compileScore({ ...directions, flight: { ...directions.flight, ...edit } }));
  }
});

test('floor motors ignore live transients throughout the second chorus and the last build', () => {
  for (const [start, end] of [[120.26, 146.347], [175.05, 219]]) {
    for (let t = start; t < end; t += .07) {
      const cue = cueAt(piece, t);
      const loud = lighting(cue, full, { attack: 1 }), soft = lighting(cue, quiet, { attack: 0 });
      assert.equal(loud.pan, soft.pan);
      assert.equal(loud.floor.power, soft.floor.power);
      assert.equal(loud.floor.reach, soft.floor.reach);
      for (const index of [-6, -1, 0, 1, 6]) {
        const a = vocalHead(loud, index), b = vocalHead(soft, index);
        assert.deepEqual({ ...a, strength: 0 }, b);
      }
    }
  }
});

test('the roof contracts into the laser entrance without extra shutter hits', () => {
  let reach = 1, power = 1;
  for (let t = 141.13; t < 146.347; t += 1 / 30) {
    const s = lighting(cueAt(piece, t), full, { attack: 1 });
    assert.equal(s.strike, 0);
    assert.ok(s.power <= power && s.reach <= reach);
    power = s.power;
    reach = s.reach;
  }
  assert.ok(reach < .34 && power < .32);
});

test('the bridge hands the room to two truss lasers, a gold solo and a final crossing', () => {
  const at = (beat: number) => lighting(cueAt(piece, piece.downbeat + beat * piece.beat), full);
  const fans = (beat: number) => at(beat).lasers!.fans;
  assert.equal(lighting(cueAt(score, .2), full).lasers, undefined);
  assert.throws(() => compileScore({ ...data, laserBridge: -1 }));
  assert.throws(() => compileScore({ ...data, laserBridge: 224 }));
  assert.equal(at(222).lasers, undefined);
  assert.deepEqual(fans(224).map(f => f.bank), [-2]);
  const crossing = fans(228);
  assert.deepEqual(crossing.map(f => f.bank), [-2, 2]);
  assert.ok(crossing[0].aim > .2 && crossing[1].aim < -.15);
  assert.ok(fans(232).every(f => Math.abs(f.aim - fixture(at(232), f.bank, 0).x) < .001));
  assert.deepEqual(fans(245).map(f => f.bank), [0]);
  assert.equal(fans(256).length, 3);
  assert.ok(fans(267).every(f => f.width < .001 && f.level > .5));
  assert.equal(fans(268).length, 0);
  assert.equal(at(269).lasers, undefined);
  assert.ok(vocalHead(at(269), 0).strength > 0);
  for (let beat = 224; beat < 268; beat += .125) {
    const state = at(beat);
    assert.equal(state.rig, 0);
    assert.equal(vocalHead(state, 0).strength, 0);
    for (const fan of state.lasers!.fans) {
      assert.ok(Math.abs(fan.aim) + fan.width <= .5);
      assert.ok(fan.level <= 1 && fan.level > 0);
      assert.match(fan.tint, /^#[a-f0-9]{6}$/);
    }
  }
});

test('the full laser fans only accent quarters even when individual rays chase', () => {
  const at = (beat: number, drums = 1, attack = 0) => lighting(cueAt(piece, piece.downbeat + beat * piece.beat),
    { ...full, drums }, { attack }).lasers!.fans;
  const even = at(228), odd = at(229);
  assert.ok(even[0].accent > even[1].accent && odd[1].accent > odd[0].accent);
  for (let beat = 224; beat < 268; beat++) {
    const hit = at(beat);
    assert.ok(hit.length && hit.every(fan => fan.accent > .5));
    assert.deepEqual(at(beat, 0), hit.map(fan => ({ ...fan, accent: 0, chase: undefined })));
    assert.ok(at(beat + .05).some(fan => fan.accent > .5));
    assert.ok(at(beat + .15).every(fan => fan.accent > 0 && fan.accent < .6));
    for (const offset of [.25, .5, .75, .99]) {
      assert.ok(at(beat + offset, 1, 1).every(fan => fan.accent === 0));
    }
  }
  assert.deepEqual(at(228), even);
});

test('one existing ray carries each sixteenth in order through crossings and the gold solo', () => {
  const fans = (beat: number, levels = full) => lighting(cueAt(piece, piece.downbeat + (224 + beat) * piece.beat),
    levels, { attack: 1 }).lasers!.fans;
  const carrier = (t: number) => {
    const lit = fans(t).filter(f => f.chase !== undefined);
    assert.equal(lit.length, 1, String(t));
    return [lit[0].bank, lit[0].chase];
  };
  assert.ok(fans(-.25).every(f => f.chase === undefined));
  for (let step = 0; step < 176; step++) {
    const beat = step / 4;
    const chosen = carrier(beat);
    assert.equal(chosen[1], step % 11 - 5);
    // The last pair goes dark a few milliseconds before the cut.
    assert.deepEqual(carrier(beat + (step === 175 ? .22 : .249)), chosen);
    const silent = fans(beat, { ...full, drums: 0 });
    assert.ok(silent.every(f => f.chase === undefined));
    const path = ({ bank, aim, width, scan }: typeof silent[number]) => [bank, aim, width, scan];
    assert.deepEqual(fans(beat).map(path), silent.map(path));
  }
  assert.deepEqual(carrier(0), [-2, -5]);
  assert.deepEqual(carrier(2.75), [2, -5]);
  assert.deepEqual(carrier(22), [0, -5]);
  assert.deepEqual(carrier(24.75), [-2, -5]);
  assert.deepEqual(carrier(0), [-2, -5]);
});

test('both sides land together on the eight counts following the gold solo', () => {
  const at = (beat: number, drums = 1) => lighting(cueAt(piece, piece.downbeat + beat * piece.beat),
    { ...full, drums }).lasers!.fans;
  for (let beat = 247; beat < 255; beat++) {
    const sides = at(beat).filter(f => f.bank);
    assert.equal(sides.length, 2);
    assert.ok(sides.every(f => f.accent === 1));
    const between = at(beat + .25), muted = at(beat + .25, 0);
    between.forEach((f, i) => {
      assert.equal(f.accent, 0);
      if (f.bank) assert.ok(f.level < .85 * muted[i].level);
      else assert.equal(f.level, muted[i].level);
    });
  }
  assert.ok(at(255).some(f => f.accent < 1));
});

test('the laser landing opens into one, then three, then one warm floor light before the teaser', () => {
  const at = (time: number) => lighting(cueAt(piece, time), quiet, { vocalsEnabled: true });
  const center = vocalHead(at(177), 0);
  assert.ok(at(174.41).lasers!.fans.every(f => f.aim === center.x));
  assert.ok(center.strength > .8 && center.y < 205);
  for (const [time, count] of [[177, 1], [182, 3], [185.6, 1]]) {
    const heads = Array.from({ length: 13 }, (_, i) => vocalHead(at(time), i - 6));
    assert.equal(heads.filter(head => head.strength > 0).length, count);
  }
  assert.equal(at(185.43).rig, 0);
  assert.ok(fixture(at(186.9), 0, 0).strength > 0);
  assert.equal(fixture(at(186.9), -2, 0).strength, 0);
  assert.ok(fixture(at(188.1), -2, 0).strength > 0);
});

test('the floor solo keeps its amber gel only until the ensemble returns, with ivory saved for the peak', () => {
  const at = (time: number) => lighting(cueAt(piece, time), full, { vocalsEnabled: true });
  assert.equal(at(129.91).cue.figure.color, 'dusk');
  assert.equal(at(174).amberSolo, undefined);
  for (const time of [177, 182, 185.6, 186.9]) assert.ok(at(time).amberSolo !== undefined);
  assert.equal(at(188.1).amberSolo, undefined);
  assert.equal(at(201).cue.figure.color, 'ruby');
  assert.equal(at(213.006).cue.figure.color, 'dawn');
  assert.deepEqual(piece.figures.filter(f => f.color === 'pearl').map(f => f.start), [216.782]);
  assert.equal(at(230).cue.figure.color, 'polar');
});

test('the last arch closes in order across the stage and stays dark until the offbeat hit', () => {
  const at = (time: number) => lighting(cueAt(piece, time), full, { attack: 1 });
  let remaining = 7;
  for (let time = 211.564; time < 212.81; time += 1 / 60) {
    const state = at(time);
    const lit = Array.from({ length: 7 }, (_, i) => fixture(state, i - 3, 0).strength > 0);
    const active = lit.filter(Boolean).length;
    assert.ok(active <= remaining && remaining - active <= 1);
    assert.ok(lit.slice(0, 7 - active).every(on => !on));
    remaining = active;
  }
  assert.equal(remaining, 0);
  for (const time of [212.81, 212.87, 213.005]) {
    const s = at(time);
    for (const side of [-1, 1]) {
      assert.equal(fixture(s, side * 3, side).strip, 0);
      assert.equal(sideHead(s, side, 3).strength, 0);
      assert.deepEqual(deckHead(s, side * 5), { back: 0, lip: 0, water: 0 });
      assert.equal(vocalHead(s, side * 3).strength, 0);
    }
  }
  const hit = at(213.006);
  assert.ok(fixture(hit, -3, 0).strength && fixture(hit, 3, 0).strength && deckHead(hit, 0).back);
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
  assert.deepEqual(count(78.53), [13, 0, 0]);
  assert.deepEqual(count(81.14), [4, 0, 0]);
  assert.deepEqual(count(86), [6, 0, 0]);
  assert.deepEqual(count(89.9), [6, 0, 0]);
  assert.deepEqual(count(92), [2, 0, 0]);
  assert.deepEqual(count(96), [6, 0, 0]);
  assert.deepEqual(count(100.6), [7, 0, 0]);
  assert.deepEqual(count(105.8), [7, 0, 0]);
  assert.deepEqual(count(113.5), [1, 0, 0]);
  assert.deepEqual(count(114.6), [2, 0, 0]);
  assert.deepEqual(count(116.4), [1, 0, 0]);
  assert.deepEqual(count(117.4), [2, 0, 0]);
  assert.deepEqual(count(118.4), [3, 0, 0]);
  assert.deepEqual(count(118.7), [3, 0, 0]);
  assert.deepEqual(count(121), [31, 4, 11]);
  assert.deepEqual(count(212.9), [0, 0, 0]);
  assert.deepEqual(count(213.01), [31, 8, 13]);
  assert.deepEqual(count(217), [35, 10, 13]);
  assert.deepEqual(count(230), [0, 0, 1]);
  for (const f of piece.figures) {
    if (f.reach > .9) assert.ok(f.start >= 214 && f.start < 219);
  }
});
