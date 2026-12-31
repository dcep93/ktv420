import { clamp, mix, smooth, tau, type Cue, type Figure, type Levels } from './score';

export function lighting(cue: Cue, levels: Levels) {
  const { beat, previous, figure, fade, travel } = cue;
  const gain = (key: keyof Levels) =>
    clamp(levels[key] * mix(previous.response[key], figure.response[key], fade));
  const drums = gain('drums'), vocals = gain('vocals'), bass = gain('bass'), other = gain('other');
  const phase = beat * tau;
  const breath = .5 - .5 * Math.cos(phase / 16);
  const pulse = Math.exp(-7 * (beat - Math.floor(beat)));
  // The drum part shifts its emphasis to the offbeat in the second half.
  // Gate both subdivisions with the actual drum envelope, including on seeks.
  const eighth = Math.exp(-11 * (beat - Math.floor(beat * 2) / 2));
  const strike = drums * (.46 + .54 * drums) * (.69 + .31 * eighth);
  const power = mix(previous.power, figure.power, fade);
  const pan = mix(previous.pan, figure.pan, travel);
  const [ice, ember, rig, bloom] = cue.duet?.exposure(beat) ?? [0, 0, 1, 0];
  // The surrounding spots follow a fraction of a beat behind the leads.
  // Chasing where a light was makes its escape readable on a silent screen.
  const pursuit = mix(previous.pursuit, figure.pursuit, travel);
  const quarry = pursuit ? cue.duet?.position(beat - .44) : undefined;
  return { cue, power, pan, phase, breath, pulse, strike, vocals, bass, other, ice, ember, rig, bloom, pursuit, quarry };
}
export type Lighting = ReturnType<typeof lighting>;

// A pattern sets the destination, zoom and hanging height for each moving head.
// Evaluate both poses at the *same* beat so swells continue through transitions.
function pose(pattern: Figure['pattern'], b: number, i: number, s: Lighting) {
  const d = Math.abs(b), side = Math.sign(b);
  const { phase, breath, other, vocals } = s;
  const sway = Math.sin(phase / 8);
  const ripple = Math.cos(phase / 8 - d * 1.5);
  const x = b * .135 + i * .024;
  const open = .7 + .38 * breath + .15 * vocals;
  switch (pattern) {
    case 'solitary': return { aim: x * .09 + .085 * sway, y: 225 + d * 42, tilt: -.16 * side,
      zoom: .34, level: d ? 0 : Math.abs(i) === 2 ? .12 : 1 };
    case 'duet': return { aim: side * (.06 + .18 * sway) + i * .021 * open, y: 324 - d * 29 + 33 * ripple,
      tilt: side * .33 * sway, zoom: .56, level: d === 1 ? 1 : d === 2 ? .13 : 0 };
    case 'columns': return { aim: x + .045 * sway, y: 244 + 57 * ripple, tilt: -.12 * side * ripple,
      zoom: .53, level: .56 + .44 * Math.cos(phase / 4 - b * .96) };
    case 'fold': return { aim: -.62 * x * open, y: 395 - 74 * d, tilt: -.44 * side,
      zoom: .62, level: .65 + .35 * ripple };
    case 'wings': return { aim: side * (.43 - .12 * breath) - .062 * b + i * .092 * open,
      y: 334 - d * 64 + 22 * sway, tilt: -.42 * side, zoom: .87, level: d ? .95 : .66 };
    case 'weave': return { aim: x * .5 + .27 * Math.sin(phase / 8 + b * 1.4 + i * .24),
      y: 272 + 91 * Math.sin(phase / 8 + b * 1.4), tilt: .44 * Math.cos(phase / 8 + b * 1.4),
      zoom: .61, level: .67 + .33 * ripple };
    case 'focus': return { aim: x * (.11 + .19 * sway) + i * .01, y: 151 + d * 43, tilt: .27 * side,
      zoom: .42, level: .57 + .43 * ripple };
    case 'sweep': return { aim: x * .74 + .22 * sway + i * .04, y: 233 + 32 * b * sway,
      tilt: .21 * sway, zoom: .68, level: .55 + .45 * Math.cos(phase / 4 - b) };
    case 'crown': return { aim: x * (1.3 - .55 * breath) - i * .073, y: 142 + 23 * d ** 2,
      tilt: side * d * .23, zoom: .78, level: .8 + .2 * ripple };
    case 'burst': return { aim: -x * (.7 + .48 * other) + i * .116 * open,
      y: 118 + 35 * (3 - d) + ripple * 33, tilt: -.35 * side * ripple, zoom: .93, level: 1 };
  }
}

export function fixture(s: Lighting, bank: number, lamp: number) {
  const { cue, phase, pan, strike, power, vocals, other, breath } = s;
  const a = pose(cue.previous.pattern, bank, lamp, s);
  const b = pose(cue.figure.pattern, bank, lamp, s);
  const delay = .035 * Math.abs(bank);
  const travel = smooth(clamp((cue.travel - delay) / (1 - delay)));
  const tween = (key: keyof typeof a) => mix(a[key], b[key], travel);
  const lead = Math.abs(bank) <= 1;
  const note = lead ? vocals : other;
  const chase = .5 + .5 * Math.cos(phase / 4 - Math.abs(bank * 5 + lamp) * .81);
  const dimmer = mix(a.level, b.level, cue.fade);
  // Fly the unlit rig out of the soloist's way. At rest all motor offsets
  // (including the stem-driven ones) resolve to the same parked pose.
  const engaged = smooth(clamp(s.rig * 2.5));
  const lift = s.cue.duet ? .78 : 1;
  const aim = tween('aim') + .29 * pan + lamp * (.012 * note + .009 * strike) +
    .024 * Math.sin(phase / 4 + bank) * other;
  const side = Math.sign(bank);
  const chaseWeight = s.quarry && side ? s.pursuit : 0;
  const prey = s.quarry ? s.quarry[side < 0 ? 0 : 2] * .01 : 0;
  const trap = prey + side * (.048 + .028 * (Math.abs(bank) - 2) - .026 * strike) + lamp * .017;
  const height = mix((tween('y') + 34 * breath - 16 * note) * lift, 380 - 74 * Math.abs(bank), chaseWeight);
  return {
    x: bank * .135 + lamp * .024,
    y: mix(102, height, engaged),
    tilt: mix(tween('tilt'), -.5 * side, chaseWeight) * engaged,
    aim: mix(bank * .135 + lamp * .024, mix(aim, trap, chaseWeight), engaged),
    width: tween('zoom') * (.69 + .34 * note + .26 * breath),
    strength: power * s.rig * dimmer * (.53 + note * .87 + strike * .3) * (.49 + .73 * chase),
  };
}
