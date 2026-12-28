import { clamp, mix, radians, smooth, tau, type Cue, type Levels, type Figure, type Vector } from './score';

const { sin, cos, PI } = Math;

export type Dancer = {
  center: Vector;
  yaw: number;
  pitch: number;
  roll: number;
  wing: number;
  scale: number;
  opacity: number;
  color: 'pearl' | 'red' | 'gold';
};

export function lead({ figure, previous, time, u, phase }: Cue, levels: Levels): Dancer {
  const a = figure.action, from = previous.action;
  const ease = smooth(u), arc = sin(PI * u), beat = tau * u, swell = arc * a.size;
  const yawDelta = ((a.yaw - from.yaw + 900) % 360) - 180;
  let yaw = (from.yaw + ease * yawDelta) * radians;
  let [x, y, z] = a.to.map((value, i) => mix(from.to[i], value, ease));
  let pitch = 0, roll = .1 * sin(time * 2.3);
  // One continuous wing stroke across edits. Accents return to it at the next pose.
  let wing = .38 + .39 * sin(phase) + .28 * levels.vocals;
  const lift = swell * cos(PI * u);
  switch (a.move) {
    case 'glide': wing -= .31 * swell; break;
    case 'rise': y += .68 * swell; pitch += .65 * lift; break;
    case 'sweep': z += 1.6 * swell; roll += .82 * swell; yaw += .7 * lift; break;
    case 'dive': y -= .89 * swell; pitch -= 1.4 * lift; wing += .62 * swell; break;
    case 'bow': pitch -= .74 * swell; wing += .52 * swell; break;
    case 'flutter': wing += .53 * swell * sin(beat * 3); y += .22 * swell; break;
    case 'leap': y += 1.27 * swell; pitch += 1.35 * lift; wing -= .8 * swell; break;
    case 'wheel': yaw += .9 * swell; roll += 1.18 * lift; x += 1.22 * lift; break;
    case 'spin': yaw += tau * ease * Math.sign(a.size); roll += .36 * swell; break;
    case 'roll': roll += tau * ease * Math.sign(a.size); y += .4 * swell; break;
    case 'loop': x += 1.7 * lift; y += 1.12 * swell * arc; pitch += tau * ease * Math.sign(a.size); break;
    case 'slalom': x += 1.38 * swell * sin(beat); roll += .91 * swell * cos(beat); break;
    case 'hover': y += .15 * swell * sin(beat * 2); wing += .32 * swell; break;
    case 'fold': wing = mix(wing, 1.46, arc ** 2); pitch -= .31 * swell; break;
    case 'unfurl': wing = mix(wing, 1.47 - 2 * u, arc); z += .7 * swell; break;
    case 'skip': y += .49 * swell * (1 - cos(beat * 2)); pitch += .36 * swell * sin(beat * 2); break;
    case 'sway': roll += .65 * swell * sin(beat); yaw += .92 * lift; break;
    case 'suspend': wing = mix(wing, .05, arc); pitch += .36 * swell; z -= 1.15 * swell; break;
  }
  y += .085 * sin(phase - 1.3) + .14 * levels.vocals;
  return { center: [x, y, z], yaw, pitch, roll, wing, scale: 1, opacity: 1, color: 'pearl' };
}

const counts = { solo: 0, duet: 1, echo: 4, line: 8, chevron: 8, carousel: 9, spiral: 14, crown: 12, cascade: 10, cross: 8 };

// Supporting dancers occupy a rotating stage around the lead. Assign stable slots
// so that an ensemble can change formation without teleporting between edits.
function slot(cast: Figure['cast'], i: number, t: number, phase: number, lead: Dancer, energy: number): Dancer {
  const side = i % 2 ? 1 : -1, n = 1 + Math.floor(i / 2);
  const theta = tau * i / counts[cast] + t * .54;
  const [lx, ly, lz] = lead.center;
  let x = 0, y = 0, z = 0, scale = .39, yaw = lead.yaw, roll = 0;
  const reach = 1 + energy * .15;
  switch (cast) {
    case 'duet':
      // Orbit on a tilted plane, passing above and below the lead.
      x = 2.36 * cos(t * .91) - .35 * lx;
      y = 1.24 * sin(t * .91) - .35 * ly;
      z = -1 + .97 * sin(t * .91);
      yaw = PI - lead.yaw; scale = .79; roll = -.5 * cos(t * .91); break;
    case 'echo':
      x = lx * .5 - (i + 1) * .92 * cos(yaw);
      y = ly + .81 * sin(t * 2 - i);
      z = -1.8 - i * 1.1; scale = .65 - i * .085; break;
    case 'line':
      x = side * (1.45 + n * 1.35); y = .65 * sin(t * 2.41 - n * .74);
      z = -1 + cos(n + t); roll = .63 * sin(t * 2 - n); yaw = i % 2 ? PI : 0; break;
    case 'chevron':
      x = lx + side * n * 1.5; y = ly * .6 + n * .26 + .24 * sin(t * 3 - n);
      z = lz - n * 1.46; scale = .62; break;
    case 'carousel':
      x = 3.85 * cos(theta); y = .92 * sin(theta + .7); z = 2.54 * sin(theta) - 1.1;
      yaw = theta + PI / 2; roll = .5; break;
    case 'spiral': {
      const r = 2 + i * .41, a = t + i * .79;
      x = r * cos(a); y = r * .62 * sin(a); z = -i * .44;
      roll = .8 * cos(a); yaw = PI / 2 + a; break;
    }
    case 'crown':
      x = 3.7 * cos(theta); y = 2.15 * sin(theta); z = -1.85 + .68 * cos(theta * 2);
      roll = .4; yaw = theta + PI / 2; break;
    case 'cascade':
      x = side * (1.92 + .85 * n); y = 3.2 * cos(n * 1.24 + t * 1.45);
      z = -2 - n * .5; yaw = side === 1 ? PI : 0; roll = .8 * side; break;
    case 'cross':
      x = side * (n * 1.53 + 3.08 * sin(t * 1.03)); y = side * (1.41 + .37 * cos(t + n));
      z = -1 - .48 * n; yaw = side === 1 ? PI : 0; break;
  }
  return {
    center: [x * reach, y * reach, z], scale, yaw, roll, opacity: 1,
    pitch: cast === 'crown' ? .5 * cos(theta) : .17 * sin(t * 3 + n),
    wing: .42 + (.28 + .44 * energy) * sin(phase - n * .75),
    color: i % 3 === 2 ? 'gold' : 'red',
  };
}

export function ensemble(cue: Cue, hero: Dancer, levels: Levels) {
  const { figure, previous, time, u, phase } = cue;
  const old = counts[previous.cast], next = counts[figure.cast];
  const dancers = [hero], progress = smooth(clamp(u * 2));
  const change = previous.cast !== figure.cast && progress < 1;
  const start = { ...hero, yaw: previous.action.yaw * radians };
  for (let i = 0; i < Math.max(old, next); i++) {
    if (i >= next && progress === 1) continue;
    const a = change && i < old ? slot(previous.cast, i, time, phase, hero, levels.other) : undefined;
    const b = i < next ? slot(figure.cast, i, time, phase, hero, levels.other) : undefined;
    if (a && b) {
      b.center = b.center.map((v, j) => mix(a.center[j], v, progress)) as Vector;
      b.scale = mix(a.scale, b.scale, progress);
      // Use a single turn offset for the entire transition. Wrapping the
      // instantaneous angle would flip direction as a bird crosses 180°.
      const before = slot(previous.cast, i, figure.start, phase, start, levels.other);
      const after = slot(figure.cast, i, figure.start, phase, start, levels.other);
      const turns = Math.round((before.yaw - after.yaw) / tau);
      b.yaw = mix(a.yaw, b.yaw + turns * tau, progress);
      b.roll = mix(a.roll, b.roll, progress);
      b.pitch = mix(a.pitch, b.pitch, progress);
    }
    const bird = b ?? a!;
    bird.opacity = i < next && i < old ? 1 : b ? progress : 1 - progress;
    bird.scale *= .5 + .5 * bird.opacity;
    dancers.push(bird);
  }
  return dancers;
}
