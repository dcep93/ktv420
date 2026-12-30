import { clamp, mix, radians, smooth, tau, type Cue, type Figure, type Levels, type Vector } from './score';
import { add, basis, cross, lerp, offset, sub, times, unit, type Basis } from './space';

const { sin, cos, max, min, abs, PI } = Math;
type Action = Figure['action'];
type Limb = { start: Vector; joint: Vector; end: Vector };
type Side = { sign: number; arm: Limb; leg: Limb; shoe: Basis };
export type Dancer = {
  origin: Vector;
  pelvis: Vector;
  waist: Basis;
  chest: Vector;
  torso: Basis;
  head: Vector;
  gaze: Basis;
  sides: Side[];
  opacity: number;
};

// Solve a two-link chain toward a hand or ankle target. The pole chooses
// which way the elbow or knee bends. Both bones retain their actual length.
function solve(start: Vector, target: Vector, pole: Vector, upper: number, lower: number): Limb {
  const direction = sub(target, start);
  const along = unit(direction);
  const d = min(upper + lower - .001, max(abs(upper - lower) + .001, Math.hypot(...direction)));
  const a = (upper ** 2 - lower ** 2 + d ** 2) / (2 * d);
  const height = Math.sqrt(max(0, upper ** 2 - a ** 2));
  const bent = unit(cross(along, cross(pole, along)));
  const joint = add(add(start, times(along, a)), times(bent, height));
  return { start, joint, end: add(start, times(along, d)) };
}

// Wrist targets in the local shoulder frame. One cycle is a left/right pair.
// Keep sharp accents in the wrists while the hips transfer weight more slowly.
function gesture(arms: Action['arms'], side: number, phase: number): Vector {
  const a = phase + (side < 0 ? PI : 0), s = sin(a), c = cos(a);
  const hit = max(0, s), snap = Math.tanh(3 * s);
  switch (arms) {
    case 'pump': return [side * .07, -.41 + s * .47, .28 + s * .55];
    case 'swing': return [side * (.05 + .34 * c), -.72 + .24 * c, .69 * s];
    case 'hit': return [side * (.11 + .88 * hit), .24 * snap, .45 - .31 * hit];
    case 'wave': return [side * (.35 + .43 * c), .51 + .49 * s, .32];
    case 'point': return [side * (.21 + .61 * hit), -.54 + 1.25 * hit, .37 + .08 * c];
    case 'windmill': return [side * (.14 + .71 * c), .94 * s, .38 + .24 * c];
    case 'cross': return [side * (.04 - .85 * abs(c)), -.25 + .19 * s, .55 + .11 * side];
    case 'robot': return [side * (.45 + .19 * c), .46 * snap, .36 + .24 * abs(s)];
    case 'roll': return [-side * .38, -.16 + .24 * s, .53 + .23 * c];
    case 'clap': return [side * mix(-.355, .72, c ** 2), .15 + .29 * sin(phase * 2), .63];
    case 'reach': return [side * (.28 + .29 * c), .76 + .29 * s, .23];
    case 'frame': return [side * (-.15 + .28 * c), .38 + .37 * s, .42];
    case 'pull': return [side * (.24 - .48 * hit), -.36 + .56 * hit, .19 + .78 * hit];
    case 'punch': return [-side * .17, .08 + .16 * c, .46 + .61 * hit];
    case 'snap': return [side * (.19 + .34 * c), -.05 + .56 * snap, .47];
    case 'sweep': return [-side * .17 + .71 * sin(phase), -.28 + .24 * c, .62];
    case 'salute': return side > 0 ? [-.18, .59 + .09 * s, .35] : [.08, -.68, .19];
    case 'lock': return [side * (.32 + .23 * snap), .14 + .19 * c, .36 + .38 * max(0, -s)];
  }
}

function foot(move: Action['move'], side: number, phase: number, size: number) {
  const a = phase + (side < 0 ? PI : 0), s = sin(a), c = cos(a), up = max(0, s);
  let x = .38, y = 0, z = 0, turn = .15, pitch = 0;
  switch (move) {
    case 'step': x += .37 * up; y = .21 * up; break;
    case 'bounce': x = .53; turn += .24 * up; break;
    case 'shuffle': x += .13 * s; z = .48 * c; y = .32 * up; pitch = .5 * up; break;
    case 'running-man': y = .81 * up ** 2; z = -.61 * c; pitch = .58 * up; break;
    case 'skate': x += .52 * up; z = -.5 * up; y = .32 * up; turn += .47 * up; break;
    case 'kick': y = .91 * up; z = 1.21 * up ** 2; pitch = -.44 * up; break;
    case 'heel-toe': turn += .59 * s; pitch = .34 * c; x += .18 * s; y = .09 * abs(c); break;
    case 'cross-step': x -= .64 * up; y = .19 * up; z = .48 * up; break;
    case 'knee-pop': y = .98 * up ** 1.5; pitch = .75 * up; z = .28 * up; break;
    case 'lunge': x = .91; z = side * .18; turn += .29; break;
    case 'squat': x = .7; turn = .52; break;
    case 'slide': x += .14 * c; y = .08 * up; z = .32 * s; break;
    case 'twist': x = .47; turn += s * .61; y = .08 * up; break;
    case 'jump': x += .52 * abs(s); y = .21 * abs(s); pitch = .46 * abs(s); break;
    case 'spin': x = .21; y = side > 0 ? .41 * abs(s) : 0; z = -.34 * up; break;
    case 'stomp': y = .63 * up ** 3; z = .23 * up; x = .58; break;
    case 'rock': z = side * .45; pitch = .21 * up; y = .08 * up; break;
    case 'freeze': x = .53; z = side * .17; break;
  }
  return { ankle: [side * x, .16 + size * y, size * z] as Vector, turn: side * turn, pitch };
}

function pose(action: Action, u: number, mirror: boolean, lag: number, levels: Levels) {
  const { move, size, cycles } = action;
  const sign = mirror !== action.mirror ? -1 : 1;
  const phase = move === 'freeze' ? .88 : tau * u * cycles - lag + .45;
  const s = sin(phase), c = cos(phase);
  const beat = .5 + .5 * cos(2 * phase);
  let dx = .18 * s, depth = .12 * beat, lean = .13, twist = .22 * c, tilt = .09 * s;
  let air = 0, spin = 0;
  switch (move) {
    case 'step': dx = -.29 * s; break;
    case 'bounce': depth += .28 * beat; lean += .24 * beat; break;
    case 'running-man': dx = -.12 * s; lean = .26; twist = -.31 * s; break;
    case 'shuffle': dx = -.2 * s; tilt = -.18 * c; break;
    case 'skate': dx = -.54 * s; tilt = .28 * s; lean = .33; break;
    case 'kick': dx = -.24 * s; lean = -.2 * abs(s); break;
    case 'heel-toe': twist = .39 * s; break;
    case 'cross-step': dx = -.13 * s; twist = -.36 * s; break;
    case 'knee-pop': dx = -.19 * s; lean = .25 * beat; break;
    case 'lunge': dx = .68 * s; depth += .35 * abs(s); tilt = -.3 * s; break;
    case 'squat': depth = .13 + .63 * (.5 + .5 * s); lean += .57 * depth; break;
    case 'slide': dx = .48 * s; tilt = .25 * s; break;
    case 'twist': twist = -.68 * s; tilt = .14 * c; break;
    case 'jump': {
      const jump = (u * cycles) % 1;
      air = .6 * 4 * jump * (1 - jump); depth = .28 * (1 - sin(PI * jump)); break;
    }
    case 'spin': spin = tau * smooth(u) * Math.round(cycles); dx = 0; break;
    case 'stomp': depth = .33 * beat; lean = .31 * beat; break;
    case 'rock': lean = .13 + .27 * s; tilt = -.23 * c; break;
    case 'freeze': tilt = -.17; twist = -.27; break;
  }
  const limbs = [-1, 1].map(side => {
    const f = foot(move, side * sign, phase, size);
    f.ankle[0] *= sign;
    f.turn *= sign;
    const hand = gesture(action.arms, side * sign, phase);
    hand[0] *= sign;
    hand[1] += levels.vocals * .12;
    return { ...f, hand: times(hand, .42 + .58 * size) };
  });
  return {
    limbs, air: air * size, spin: sign * spin, dx: sign * dx * size,
    depth: size * depth + levels.drums * .095, lean, twist: sign * twist, tilt: sign * tilt,
    nod: .08 * s - levels.vocals * .18,
  };
}

// Ground constraints precede the leg solve. Lower the pelvis as far as the
// planted foot requires so neither heel floats when a lunge gets wider.
function rig(cue: Cue, levels: Levels, origin: Vector, face: number, mirror: boolean, lag: number): Dancer {
  const { figure, previous, u } = cue;
  const blend = smooth(clamp(u * figure.duration / .18));
  const now = pose(figure.action, u, mirror, lag, levels);
  const prev = blend === 1 || previous === figure ? now : pose(previous.action, 1, mirror, lag, levels);
  const value = (key: Exclude<keyof typeof now, 'limbs' | 'spin'>) => mix(prev[key], now[key], blend);
  const yaw = face + now.spin, floor = basis(yaw);
  const tilt = value('tilt'), twist = value('twist'), lean = value('lean');
  const waist = basis(yaw - twist * .35, 0, -tilt * .44);
  const torso = basis(yaw + twist, lean, tilt);
  const air = value('air'), dx = value('dx');
  const hips = offset(origin, floor, dx, air, -.09);
  let height = 1.95 - value('depth');
  const legs = now.limbs.map((foot, i) => {
    const before = prev.limbs[i];
    const ankle = add(offset(origin, floor, ...lerp(before.ankle, foot.ankle, blend)), [0, air, 0]);
    const sign = i ? 1 : -1;
    const socket = offset(hips, waist, sign * .23, 0, 0);
    const [x, y, z] = sub(ankle, socket);
    height = min(height, y + Math.sqrt(max(0, 1.88 ** 2 - x * x - z * z)));
    const shoe = basis(yaw + mix(before.turn, foot.turn, blend), mix(before.pitch, foot.pitch, blend));
    return { sign, ankle, socket, shoe };
  });
  const pelvis = add(hips, [0, height, 0]);
  const chest = offset(pelvis, torso, 0, 1.02, 0);
  const head = offset(chest, torso, 0, .51, .05);
  const gaze = basis(yaw + .48 * twist, lean * .25 + value('nod'), tilt * .56);
  const sides = legs.map(({ sign, ankle, socket, shoe }, i) => {
    const shoulder = offset(chest, torso, sign * .42, -.02, 0);
    const wrist = offset(shoulder, torso, ...lerp(prev.limbs[i].hand, now.limbs[i].hand, blend));
    const armPole = offset([0, 0, 0], torso, sign * .74, -.8, -.72);
    const kneePole = offset([0, 0, 0], floor, sign * .31, .06, 1);
    return { sign, shoe, arm: solve(shoulder, wrist, armPole, .55, .53),
      leg: solve(add(socket, [0, height, 0]), ankle, kneePole, .94, .95) };
  });
  return { origin, pelvis, waist, chest, torso, head, gaze, sides, opacity: 1 };
}

export function lead(cue: Cue, levels: Levels): Dancer {
  const { figure: { action }, previous: { action: from }, u } = cue;
  const t = smooth(u);
  const delta = (action.yaw - from.yaw + 900) % 360 - 180;
  const origin: Vector = [mix(from.to[0], action.to[0], t), 0, mix(from.to[1], action.to[1], t)];
  return rig(cue, levels, origin, (from.yaw + t * delta) * radians, false, 0);
}

const counts = { solo: 0, duet: 1, trio: 2, line: 4, chevron: 6, arc: 4, stagger: 4, circle: 6, split: 4, cascade: 6 };
function mark(cast: Figure['cast'], slot: number, time: number): Vector {
  const side = slot % 2 ? 1 : -1, rank = 1 + Math.floor(slot / 2);
  switch (cast) {
    case 'duet': return [3.14 * side, 0, -.76];
    case 'trio': return [2.7 * side, 0, -.91];
    case 'line': return [2.66 * rank * side, 0, -.34];
    case 'chevron': return [2.56 * rank * side, 0, -rank * 1.48];
    case 'arc': return [2.94 * rank * side, 0, rank === 1 ? -2.45 : -.46];
    case 'stagger': return [(2.1 + rank * 1.17) * side, 0, rank === 1 ? -2.8 : -.26];
    case 'circle': {
      // Two mirrored orbits leave a clear lane for the soloist.
      const angle = time * .62 + rank * tau / 3;
      return [side * (5.1 + 2.37 * sin(angle)), 0, -3.72 + 2.64 * cos(angle)];
    }
    case 'split': return [side * (1.15 + 2.26 * rank), 0, -.82 * rank];
    case 'cascade': return [side * (1.18 + 2.03 * rank), 0, -rank * 1.51];
    case 'solo': return [0, 0, 0];
  }
}

export function ensemble(cue: Cue, hero: Dancer, levels: Levels): Dancer[] {
  const { figure, previous, time, u } = cue;
  const old = counts[previous.cast], next = counts[figure.cast];
  const dancers = [hero], t = smooth(clamp(u * 2));
  // Block the formation around the moving lead in camera-relative space.
  // A cut can change our view without hiding partners behind one another.
  const angle = cue.camera[0] * radians;
  const floor = basis(angle);
  for (let i = 0; i < max(old, next); i++) {
    if (i >= next && t === 1) continue;
    const side = i % 2 ? 1 : -1;
    const hidden: Vector = [side * 17, 0, -4];
    const from = i < old ? mark(previous.cast, i, time) : hidden;
    const to = i < next ? mark(figure.cast, i, time) : hidden;
    const [x, , z] = lerp(from, to, t);
    const origin = offset(hero.origin, floor, x + side * levels.other * .22, 0, z);
    const delay = (cast: Figure['cast']) => cast === 'cascade' ? .76 : cast === 'stagger' ? .52 : .12;
    const lag = (1 + Math.floor(i / 2)) * mix(delay(previous.cast), delay(figure.cast), t);
    const dancer = rig(cue, levels, origin, angle - .22 * side, side < 0, lag);
    dancer.opacity = i >= old ? t : i >= next ? 1 - t : 1;
    dancers.push(dancer);
  }
  return dancers;
}
