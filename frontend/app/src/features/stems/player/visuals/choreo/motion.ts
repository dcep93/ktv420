import { clamp, mix, smooth, tau, type Cue, type Figure, type Levels } from './score';
import { driftAt, flightAt } from './flight';
import { lasersAt } from './lasers';

export type Articulation = { attack?: number; vocalsEnabled?: boolean; floor?: Levels };

// Each source closes at its own position. Leave a short pocket of darkness
// before the surprise return. The moving steel continues through the cut.
export function shutter(cue: Cue, x: number) {
  if (!cue.figure.wipe) return 1;
  const start = .72 * clamp(.5 + x / 1.04);
  return 1 - smooth(clamp((cue.u - start) / .14));
}

// Each entrance has a definite attack and takes one beat to finish opening.
function fadeUp(age: number) {
  return age < -1e-9 ? 0 : .5 + .5 * smooth(clamp(age));
}

// A cue controls the footprint separately from its intensity. Shutters
// open from the center out, after the music has modulated the dimmers.
function reveal(reach: number, start: number, range = .06) {
  return smooth(clamp((reach - start) / range));
}

function heldPattern(pattern: Figure['pattern']) {
  return Number(pattern === 'still' || pattern === 'drift');
}

const roof = [
  [-.06, .05, .19], // center bar, from the middle lamp out to the tips
  [.22, .32, .47],
  [.41, .5, .69],
  [.63, .75, .9],
];

// A shutter holds through a 24 fps frame, then fades completely before
// the next sixteenth. Seek and pause sample the same envelope as playback.
function shutterPulse(time: number, hits?: number[]) {
  if (!hits) return;
  for (let i = hits.length - 1; i >= 0; i--) {
    const age = time - hits[i];
    if (age >= 0) return 1 - smooth(clamp((age - .042) / .066));
  }
  return 0;
}

export function lighting(cue: Cue, levels: Levels, live?: Articulation) {
  const { beat, previous, figure, fade, travel } = cue;
  const gain = (key: keyof Levels, value = levels[key]) =>
    clamp(value * mix(previous.response[key], figure.response[key], fade));
  const drums = gain('drums'), bass = gain('bass'), other = gain('other');
  const vocals = clamp((gain('vocals') - .05) / .95);
  const phase = beat * tau;
  const breath = .5 - .5 * Math.cos(phase / 16);
  const quarter = Math.exp(-12 * (beat - Math.floor(beat)));
  const eighth = Math.exp(-16 * (beat - Math.floor(beat * 2) / 2));
  const still = mix(heldPattern(previous.pattern), heldPattern(figure.pattern), travel);
  const drift = mix(Number(previous.pattern === 'drift'), Number(figure.pattern === 'drift'), fade);
  // A soft pulse crests on the beat across the whole roof. Between beats
  // the winches and pans keep moving independently of drum transients.
  const pulsed = mix(Number(previous.pulse !== undefined), Number(figure.pulse !== undefined), fade);
  const pulseAt = (f: Figure) => (f.pulse ?? 0) * (.5 + .5 * Math.cos(phase * (f.doubleTime ? 2 : 1))) ** 2;
  const pulse = mix(pulseAt(previous), pulseAt(figure), fade) * clamp(drums * 6);
  const attack = live?.attack === undefined ? drums ** 2 : gain('drums', live.attack);
  const reactive = clamp(Math.max(attack * 1.62, drums * (.16 + .91 * eighth + .55 * quarter)));
  // In a held passage only the start of a bar gets a soft pulse. Written
  // hits take over both triggers so a quieter attack cannot re-open them.
  const written = shutterPulse(cue.time, figure.shutters);
  // The center truss doubles the last pickup. Close the automatic deck
  // fan just before it so it cannot follow the voice into blue.
  const voiceHit = clamp(gain('vocals') * 6);
  const footlights = (shutterPulse(cue.time, figure.footlights) ?? 0) * voiceHit;
  const overhead = (shutterPulse(cue.time, figure.overhead) ?? 0) * voiceHit;
  const handoff = figure.overhead?.[0];
  const voiceOn = gain('vocals', 1) > 0 && (live?.vocalsEnabled ?? levels.vocals > 0);
  const flight = flightAt(cue.flight, cue.time);
  const flightLevel = flight && voiceOn ? .32 + .023 * gain('vocals') : 0;
  const sway = driftAt(cue.flight, cue.time);
  const bar = Math.exp(-4 * (beat - 4 * Math.floor(beat / 4)));
  const strike = written === undefined
    ? (1 - pulsed) * mix(reactive, Math.min(.16, .32 * drums * bar), still)
    : written * clamp(drums * 6) * mix(1, .14, still);
  const step = Math.floor(beat * 4);
  const power = mix(previous.power, figure.power, fade);
  const lasers = lasersAt(cue.laserBeat, drums, other);
  // Douse the broad cones and voice fan before the first laser draws in.
  const house = 1 - (lasers?.amount ?? 0);
  const fan = house * (handoff === undefined ? 1 : smooth(clamp((handoff - cue.time) / .18)));
  const rig = mix(previous.rig, figure.rig, fade) * house;
  const reach = mix(previous.reach, figure.reach, fade);
  const changing = (previous.pattern === 'drift') !== (figure.pattern === 'drift');
  const regularReach = changing ? (previous.pattern === 'drift' ? figure : previous).reach : reach;
  const pairReach = changing ? (previous.pattern === 'drift' ? previous : figure).reach : reach;
  const wings = reveal(reach, .62, .34);
  const wash = reveal(reach, .22, .62);
  const pan = mix(previous.pan, figure.pan, travel);
  // A negative landing crosses the two banks. A held cue can pull them
  // apart without disrupting the independent swing of the chime lamps.
  const crossing = .135 * (.18 - .82 * Math.sin(phase / 32));
  const pairAim = mix(previous.pairAim ?? crossing, figure.pairAim ?? crossing, travel);
  // One partner leads and the other catches up at the end of the move.
  const pairLean = previous.pairAim !== undefined && figure.pairAim !== undefined
    ? .48 * Math.abs(figure.pairAim - previous.pairAim) * travel * (1 - travel) : 0;
  const climax = smooth(clamp((power - .87) / .13)) * reveal(reach, .92);
  // Floor motors follow continuous paths, even when a hit cuts between
  // two dimmer settings. No live level or drum detection steers a motor.
  const glide = smooth(clamp((cue.time - figure.start) / Math.min(1.1, figure.duration)));
  const floorLevels = live?.floor ?? levels;
  const floor = {
    power: mix(previous.power, figure.power, glide),
    reach: mix(previous.reach, figure.reach, glide),
    bass: gain('bass', floorLevels.bass), other: gain('other', floorLevels.other),
    drums: gain('drums', floorLevels.drums), vocals: gain('vocals', floorLevels.vocals),
    voiceOn,
  };
  const bells = figure.bells
    ? { bank: figure.bells.bank, age: beat - figure.bells.beat } : undefined;
  const amberSolo = cue.laserBeat !== undefined && cue.laserBeat >= 44 && cue.laserBeat < 64 ? cue.laserBeat - 44 : undefined;
  return { cue, power, rig, reach, regularReach, pairReach, wings, wash, pan, phase, breath, pulse, pulsed, step, strike, footlights, amberSolo,
    vocals, bass, other, climax, still, drift, pairAim, pairLean, bells, sway, flight, flightLevel, overhead, fan, lasers, floor };
}
export type Lighting = ReturnType<typeof lighting>;

export function fixtureGel(s: Lighting, bank: number, lamp: number) {
  if (s.bells?.bank === bank) return 0;
  // On the vocal entrance, flank the pale center with matching lavender.
  if (bank === 0 && Math.abs(lamp) === 1 && (s.cue.figure.color === 'lilac' || s.cue.figure.color === 'seaglass')) return 1;
  const gel = Math.abs(bank) === 3 ? 0 : bank === 0 ? 2 : 1;
  return lamp === 0 || (Math.abs(bank) + Math.abs(lamp)) % 2 ? gel : Math.max(0, gel - 1);
}

// The beams can change formation inside a bar. The motors carrying them
// follow the much longer moves in rig.ts, independent of every dimmer.
function pose(pattern: Figure['pattern'], b: number, i: number, s: Lighting) {
  const d = Math.abs(b), side = Math.sign(b);
  const { phase, breath } = s;
  const sway = Math.sin(phase / 8), ripple = Math.cos(phase / 8 - d * 1.5);
  const x = b * .135 + i * .024;
  const open = .7 + .38 * breath;
  switch (pattern) {
    case 'still': return { aim: x + i * (.009 * breath - .003), zoom: .64, level: 1 };
    case 'drift': {
      // The low pairs pass through one another. The outboard chimes
      // keep their own pools well clear of the crossing.
      const landing = d === 2 ? b * .135 * .94 : b * s.pairAim + s.pairLean;
      const offset = d === 2 ? .039 : .047 + .027 * breath;
      return { aim: landing + i * offset, zoom: i ? .49 : .65, level: i ? .8 : 1 };
    }
    case 'solitary': return { aim: x * .18 + .096 * sway, zoom: .56, level: d ? .05 : 1 };
    case 'duet': return { aim: side * (.15 + .13 * sway) + i * .052 * open,
      zoom: .65, level: d === 1 ? 1 : d === 3 ? .36 : .09 };
    case 'columns': return { aim: x + .045 * sway, zoom: .69, level: .7 + .3 * ripple };
    case 'fold': return { aim: -.68 * x * open, zoom: .67, level: .66 + .34 * ripple };
    case 'wings': return { aim: side * (.48 - .12 * breath) - .067 * b + i * .097 * open,
      zoom: .96, level: d ? 1 : .6 };
    case 'split': {
      // A wide rake on the right and a tighter, crossing fan on the left.
      const aim = b < 0 ? -.385 + .065 * d + i * .103 : b > 0 ? .49 - .09 * d + i * .075 : .116 + i * .076;
      return { aim, zoom: .91, level: b < 0 ? .88 : b > 0 ? 1 : .6 };
    }
    case 'weave': return { aim: x * .5 + .27 * Math.sin(phase / 8 + b * 1.4 + i * .24),
      zoom: .74, level: .7 + .3 * ripple };
    case 'focus': return { aim: x * (.09 + .2 * sway) + i * .014, zoom: .49, level: .73 + .27 * ripple };
    case 'sweep': return { aim: x * .74 + .22 * sway + i * .044, zoom: .81, level: .68 + .32 * ripple };
    case 'crown': return { aim: x * (1.3 - .55 * breath) - i * .073, zoom: .85, level: .8 + .2 * ripple };
    case 'burst': return { aim: b * .128 + i * .082 * open, zoom: .88, level: 1 };
  }
}

export function fixture(s: Lighting, bank: number, lamp: number, deckBelowLens = 766) {
  const { cue, phase, pan, strike, power, vocals, other, breath, rig, step, still } = s;
  const a = pose(cue.previous.pattern, bank, lamp, s);
  const b = pose(cue.figure.pattern, bank, lamp, s);
  const delay = .045 * Math.abs(bank);
  const travel = smooth(clamp((cue.travel - delay) / (1 - delay)));
  const { from, to, travel: motor, fades } = cue.rig;
  const start = from[bank + 3], end = to[bank + 3];
  const note = mix(Math.abs(bank) <= 1 ? vocals : other, .35 * s.bass + .25 * other, s.pulsed) * (1 - still);
  const chase = .5 + .5 * Math.cos(phase / 4 - Math.abs(bank * 5 + lamp) * .81);
  const dimmer = mix(a.level, b.level, cue.fade);
  // Crossfade whole groups when leaving the chorus. Each pair keeps its
  // original color channel so the gel can dissolve along with the light.
  const threshold = Math.abs(bank) !== 1 || Math.abs(lamp) > 1 ? Infinity :
    lamp === 0 ? -.06 : lamp === bank ? .07 : .165;
  let pair = reveal(s.pairReach, threshold);
  if (cue.previous.pairAim !== undefined && cue.figure.pairAim !== undefined && Number.isFinite(threshold)) {
    // Keep the two center lamps alive. The four neighbors peel away in
    // overlapping fades, then retrace the sequence on the way back in.
    const order = (lamp === bank ? .18 : 0) + (bank > 0 ? .09 : 0);
    const opening = cue.figure.reach > cue.previous.reach;
    const progress = clamp((cue.fade - (opening ? .27 - order : order)) / .73);
    pair = mix(reveal(cue.previous.reach, threshold), reveal(cue.figure.reach, threshold), smooth(progress));
  }
  const active = mix(reveal(s.regularReach, roof[Math.abs(bank)][Math.abs(lamp)]), pair, s.drift);
  const entry = bank === 0 && fades ? fades[lamp + 1] : undefined;
  const lampGain = entry !== undefined ? fadeUp(cue.beat - entry) :
    cue.figure.pattern === 'still' ? fadeUp(cue.beat) : 1;
  // The three inner heads of one neighboring bar enter from the inside
  // out at +0.5, +1 and +1.5 beats. Each dies away in the same order.
  const bellAge = s.bells?.bank === bank && Math.abs(lamp) <= 1
    ? s.bells.age - (1 + .5 * Math.sign(bank) * lamp) : undefined;
  const bell = bellAge === undefined ? 0 : fadeUp(bellAge) * (1 - reveal(bellAge, 1, 1.45)) *
    (Math.abs(bank) === 2 ? .58 * reveal(bellAge, 0, .22) : 1);
  const solo = 1 - reveal(s.reach, .1, .22);
  const focus = (1 - still) * (1 - reveal(mix(cue.previous.reach, cue.figure.reach, cue.travel), .1, .22));
  const beatBank = Math.abs(Math.floor(step / 2)) % 4;
  const accent = strike * (Math.abs(bank) === beatBank ? 1 : bank === 0 ? .14 + .86 * solo : .14);
  // Keep both edges on the scored path. A fast syllable can change the
  // dimmer without steering the head or pulsing the lens zoom.
  const aim = mix(a.aim, b.aim, travel) + .28 * pan;
  const zoom = .94 + .22 * breath - (lamp ? .2 * still : 0);
  const beam = power * dimmer * (.71 + note * .74) * (.65 + .52 * chase) + accent * .59 + solo * .15;
  const strip = (.19 + power * (.23 + .39 * dimmer + .24 * note) + accent) * (1 - solo * .9);
  // The outer pair carries the bass sustain in the opening trio.
  const held = dimmer * (power + (lamp ? .4 : .85) * strike) + mix(lamp ? .1 : 0, .045, s.drift) * s.bass;
  const head = {
    x: bank * .135 + lamp * .024,
    y: mix(start[0], end[0], motor),
    tilt: mix(start[1], end[1], motor) * Math.PI / 180,
    aim: mix(aim, lamp * .034 + .022 * Math.sin(phase / 16), focus),
    width: bell ? .34 : mix(a.zoom, b.zoom, travel) * (zoom + .45 * focus),
    diffusion: 0,
    fold: 0,
    strength: rig * (active * lampGain * (mix(beam, held, still) + s.pulse) + (other > 0 ? .38 * bell : 0)),
    strip: active * rig * (mix(strip, .025 * lampGain + .72 * strike, still) + .84 * s.pulse + (bank === 0 ? .24 * s.overhead : 0)),
  };
  if (cue.split) {
    const target = pose('split', bank, lamp, s);
    head.aim = mix(head.aim, target.aim, cue.split);
    head.width = mix(head.width, target.zoom * zoom, cue.split);
  }
  if (s.sway && Math.abs(bank) === 1) {
    const bar = bank < 0 ? s.sway.left : s.sway.right;
    head.x += bar.x;
    head.y += bar.y;
    head.tilt += bar.roll;
  }
  if (s.flight) {
    const { amount, ribbons, travel, relight, settle } = s.flight;
    const ribbon = lamp === 0 && ribbons.find(r => r.bank === bank);
    if (s.flightLevel) {
      const normal = ribbon ? 1 - travel + relight : 1 - amount;
      head.strength *= normal;
      head.strip *= normal;
    }
    if (ribbon && !relight) {
      // Finish the zoom and roll with the glide. The crease stays
      // still even as each new shaft fades in from darkness.
      const slope = Math.max(190, 735 - ribbon.lift);
      const rise = smooth(clamp(ribbon.lift / 350));
      const target = head.x + (deckBelowLens - head.y) / slope;
      head.aim = mix(head.aim, target, travel);
      head.diffusion = (.94 - .28 * rise) * travel;
      head.width = mix(head.width, 1.35 + .16 * mix(breath, .5, settle) - .25 * rise, travel);
      head.fold = Math.sin(phase / 3.8 - bank * .62) * (1 - settle);
      const light = s.flightLevel * ribbon.level * travel;
      head.strength += light * (1 + .21 * rise);
      head.strip += .075 * light;
    }
  }
  const gate = shutter(cue, head.x);
  head.strength *= gate;
  head.strip *= gate;
  return head;
}

// The last two lasers meet at center. Pick up their landing
// with one amber blade, let two more unfold behind it, then gather again.
function afterLasers(s: Lighting, index: number, age: number) {
  const rise = smooth(clamp(age / 2.2));
  const open = smooth(clamp((age - 6) / 4)) * smooth(clamp((16 - age) / 4));
  const turn = Math.sin(age * tau / 16);
  const intensity = index === 0 ? .92 + .23 * rise : Math.abs(index) === 1 ? .76 * open : 0;
  return {
    x: index * .116 / 6,
    aim: .115 * turn + index * .165 * open,
    y: 560 - rise * (370 + 64 * turn) + Math.abs(index) * 46,
    width: 1.32 + .53 * rise,
    strength: s.floor.voiceOn ? s.fan * intensity * (.84 + .35 * s.floor.vocals) : 0,
  };
}

export function vocalHead(s: Lighting, index: number) {
  if (s.amberSolo !== undefined) return afterLasers(s, index, s.amberSolo);
  const u = index / 6, edge = Math.abs(u);
  // Stacked backing voices can sustain through line breaks. Close the
  // outer blades on the handoff so the next phrase has room to unfurl.
  const { sweep } = s.cue.rig;
  const arc = s.cue.rig.arc ** 2;
  const lift = .46 + .23 * s.breath + .23 * arc;
  const spread = .065 + (.17 + .19 * s.floor.power) * lift * (.56 + .44 * arc);
  const voice = clamp(s.floor.vocals * 1.25);
  const open = smooth(clamp((voice - edge * .24) * 2.3));
  return {
    x: u * .116,
    aim: u * spread + .145 * sweep * (1 - edge * .36),
    y: 590 - 480 * lift + 129 * edge ** 2 + 117 * (1 - arc) * edge,
    width: 1,
    strength: shutter(s.cue, u * .116) * s.fan * (1 - s.still) * reveal(s.reach, .13 + .12 * Math.abs(index)) *
      open * voice * (1.42 - .27 * edge) * (.68 + .32 * arc) * clamp(s.power * 12) * (1 - .34 * s.pulsed),
  };
}

// Pairs of heads on vertical booms swivel in opposition to the roof.
export function sideHead(s: Lighting, side: number, index: number) {
  const y = 442 + 71 * index;
  const u = index / 4;
  const swing = Math.sin(s.phase / 16 - u * .79);
  return {
    x: side * .519, y,
    aim: side * (.04 + .42 * swing - .19 * u) + .17 * s.pan,
    top: 65 + 295 * u + 94 * Math.cos(s.phase / 12 + u),
    strength: shutter(s.cue, side * .519) * reveal(s.reach, .62 + .07 * (4 - index)) * s.rig *
      (s.power * (.24 + .63 * s.other) * (.5 + .5 * Math.cos(s.phase / 4 - index)) +
      s.strike * (Math.floor(s.step / 2) % 2 === (side > 0 ? 1 : 0) ? .84 : .04)),
  };
}

export function deckHead(s: Lighting, index: number) {
  const edge = Math.abs(index) / 12;
  const gate = shutter(s.cue, index / 12 * .42);
  return {
    back: gate * reveal(s.reach, .31 + .6 * edge),
    lip: gate * reveal(s.reach, .51 + .42 * edge),
    water: gate * reveal(s.reach, .62 + .3 * edge),
  };
}
