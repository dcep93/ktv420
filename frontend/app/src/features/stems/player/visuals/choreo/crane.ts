import { mix, radians, type Cue, type Levels, type Vector } from './score';
import type { Dancer } from './motion';

const { sin, cos } = Math;
type Context = CanvasRenderingContext2D;

// All dancers and silk streamers share a pinhole camera. The camera tracks
// more tightly in portrait so the lead stays in the shot on a phone.
export function lens(cue: Cue, hero: Dancer, width: number, height: number) {
  const [azimuth, elevation, distance] = cue.camera;
  const ca = cos(azimuth * radians), sa = sin(azimuth * radians);
  const ce = cos(elevation * radians), se = sin(elevation * radians);
  const [hx, hy, hz] = hero.center;
  const focal = Math.min(height * 1.53, width * 1.04) * Math.min(1, .72 + distance * .034);
  const track = width < height ? .82 : .44;
  return ([x, y, z]: Vector): Vector => {
    x -= hx * track; y -= hy * .59; z -= hz * .32;
    const depth = x * sa + z * ca;
    const d = distance - depth * ce - y * se;
    const unit = focal / Math.max(1, d);
    return [width * .5 + (x * ca - z * sa) * unit, height * .535 - (y * ce - depth * se) * unit, d];
  };
}

type Projection = ReturnType<typeof lens>;

// Local +X points at the beak. Pitch around the lateral axis, bank around
// the spine, then turn about world Y. Cache the basis once per bird.
function model(bird: Dancer) {
  const [x, y, z] = bird.center, s = bird.scale;
  const cr = cos(bird.roll), sr = sin(bird.roll);
  const cp = cos(bird.pitch), sp = sin(bird.pitch);
  const cy = cos(bird.yaw), sy = sin(bird.yaw);
  return (a: number, b: number, c: number): Vector => {
    const up = b * cr - c * sr, side = c * cr + b * sr;
    const front = a * cp - up * sp;
    return [x + s * (front * cy - side * sy), y + s * (a * sp + up * cp), z + s * (front * sy + side * cy)];
  };
}

const paper = {
  pearl: ['#fffef4', '#ffedc9', '#efc99b', '#d69876', '#9c4c47', '#672441', '#ec3536', '#ffbd53'],
  red: ['#ffdaad', '#ff9a62', '#ff5636', '#d72b30', '#ac142c', '#730d28', '#fff7d1', '#ffe2a1'],
  gold: ['#fffde2', '#ffe79e', '#ffbd57', '#ef7e32', '#bd3c2a', '#7b1527', '#fff4cc', '#ffffff'],
};

function path(ctx: Context, points: Vector[]) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
}

function silk(ctx: Context, project: Projection, tail: Vector, bird: Dancer, phase: number, voice: number) {
  const [x, y, z] = tail;
  const direction = bird.yaw;
  const length = 2.1 + 2.7 * voice;
  let top = project(tail), bottom = top;
  for (let i = 1; i <= 32; i++) {
    const u = i / 32, wave = u * 9 - phase;
    const width = (.052 + .044 * voice) * (1 - u ** 3);
    const px = x - length * u * cos(direction) + u * .45 * sin(wave);
    const py = y - .7 * u - (.19 + voice * .3) * sin(u * Math.PI) * sin(wave);
    const pz = z - length * u * sin(direction) + .4 * u * cos(wave);
    const a = project([px, py + width * cos(wave), pz + width * sin(wave)]);
    const b = project([px, py - width * cos(wave), pz - width * sin(wave)]);
    if (Math.min(top[2], a[2]) > 1) {
      path(ctx, [top, a, b, bottom]);
      ctx.strokeStyle = ctx.fillStyle = cos(wave) > 0 ? '#ff4338' : '#ffbd57';
      ctx.lineWidth = .8;
      ctx.fill(); ctx.stroke();
    }
    top = a; bottom = b;
  }
}

function crane(ctx: Context, project: Projection, bird: Dancer, phase: number, levels: Levels, floor: number) {
  const transform = model(bird), colors = paper[bird.color];
  const lead = bird.color === 'pearl';
  const p = (x: number, y: number, z = 0) => project(transform(x, y, z));
  const keel = p(0, -.29), peak = p(.02, .34);
  const chest = p(.57, .07), rump = p(-.54, .06);
  const head = p(1.07, .94), chin = p(1.02, .75), bill = p(1.49, .53);
  const tail = p(-1.57, .78);
  if (lead && levels.vocals > .01) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, levels.vocals * 3);
    silk(ctx, project, transform(-1.52, .75, 0), bird, phase, levels.vocals);
    ctx.restore();
  }

  const folds: { points: Vector[]; shade: number; depth: number }[] = [];
  function face(shade: number, ...points: Vector[]) {
    if (points.some(point => point[2] < .7)) return;
    folds.push({ points, shade, depth: points.reduce((sum, p) => sum + p[2], 0) / points.length });
  }
  // Tapered reverse folds form the neck, tail, crown and beak.
  for (const side of [-1, 1]) {
    const hip = p(-.1, .015, side * .27), shoulder = p(.3, .05, side * .2);
    const nape = p(.35, .17, side * .09), cheek = p(1.16, .8, side * .048);
    face(1, nape, head, chin);
    face(2, chin, chest, nape);
    face(0, head, cheek, chin);
    face(6, head, bill, cheek);
    face(4, chin, cheek, bill);
    face(3, rump, tail, hip);
    face(1, tail, p(-.18, .14, side * .065), hip);
    face(2, peak, nape, chest);
    face(3, peak, chest, shoulder);
    face(1, peak, shoulder, hip);
    face(2, hip, rump, peak);
    face(4, keel, shoulder, hip);
    face(2, keel, shoulder, chest);
    face(3, keel, hip, rump);

    const angle = bird.wing + side * .05 * sin(phase);
    const wing = (x: number, span: number, camber: number) =>
      p(x, .03 + span * sin(angle) + camber * cos(angle), side * (.19 + span * cos(angle) - camber * sin(angle)));
    const tip = wing(-.88, 2.08, .06);
    const elbow = wing(.21, .75, .11), edge = wing(-.72, .92, -.075);
    const spine = wing(-.12, .82, .19);
    // The tips and gilt stripes are cut into the wing itself so they
    // remain visible on both sides as the paper turns.
    const shadow = .5 + .5 * sin(angle + bird.roll * side);
    face(shadow, shoulder, elbow, spine, hip);
    face(1 + shadow, hip, spine, edge);
    face(3, hip, edge, rump);
    if (lead) {
      const inset = (v: Vector, u: number) => v.map((value, i) => mix(value, tip[i], u)) as Vector;
      const a = inset(elbow, .74), b = inset(spine, .67), c = inset(edge, .59);
      const d = inset(elbow, .78), e = inset(spine, .71), f = inset(edge, .63);
      face(shadow, elbow, a, b, spine);
      face(2 + shadow, spine, b, c, edge);
      face(7, a, d, e, b);
      face(7, b, e, f, c);
      face(6, d, tip, e);
      face(6, e, tip, f);
    } else {
      face(shadow, elbow, tip, spine);
      face(2 + shadow, spine, tip, edge);
    }
  }
  folds.sort((a, b) => b.depth - a.depth);
  if (lead) {
    ctx.save();
    ctx.globalAlpha = .12 + .09 * levels.bass;
    for (const { points, shade } of folds) {
      path(ctx, points.map(([x, y, z]) => [
        x + 10 * sin(.031 * y + phase), floor + Math.abs(floor - y) * .4, z,
      ]));
      ctx.fillStyle = colors[Math.floor(shade)];
      ctx.fill();
    }
    ctx.restore();
  }
  for (const { points, shade } of folds) {
    path(ctx, points);
    const base = Math.floor(shade);
    ctx.fillStyle = colors[base];
    if (base !== shade) {
      const a = parseInt(colors[base].slice(1), 16), b = parseInt(colors[base + 1].slice(1), 16);
      const channel = (shift: number) => mix((a >> shift) & 255, (b >> shift) & 255, shade - base);
      ctx.fillStyle = `rgb(${channel(16)},${channel(8)},${channel(0)})`;
    }
    ctx.fill();
    // A fine crease on the lead keeps adjoining faces legible at full screen.
    if (lead) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(98,39,40,.18)';
      ctx.stroke();
    }
  }
}

export function dancers(ctx: Context, cast: Dancer[], project: Projection, cue: Cue, levels: Levels, floor: number) {
  const ordered = cast.map(bird => ({ bird, pos: project(bird.center) })).sort((a, b) => b.pos[2] - a.pos[2]);
  for (const { bird, pos } of ordered) {
    if (pos[2] < 1.8 || bird.opacity <= 0) continue;
    ctx.save();
    ctx.globalAlpha = bird.opacity;
    crane(ctx, project, bird, cue.phase, levels, floor);
    ctx.restore();
  }
}
