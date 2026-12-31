import { beam, pool } from '../stageLight';
import { seed } from '../stemScene';
import { clamp, mix, smooth, tau } from './score';
import type { Lighting } from './motion';
import { floor, layout } from './stage';
import type { SkinId } from './skins';

type Brush = CanvasRenderingContext2D;
type Stage = ReturnType<typeof layout>;
type Point = { x: number; y: number };
const ice = { gel: '#00beff', edge: '#67faff', center: '#d7ffff' };
const ember = { gel: '#ff4216', edge: '#ffab29', center: '#fff3b2' };
type Color = typeof ice;

// Airborne fixtures leave a finite exposure, reconstructed backwards from
// the current beat. No frame buffers accumulate on pause, seek or replay.
function path(s: Lighting, stage: Stage, partner: 0 | 1) {
  const track = s.cue.duet!;
  const channel = partner * 2;
  const { span, mid, unit } = stage;
  const { beat } = s.cue;
  const strength = partner ? s.ember : s.ice;
  const note = partner ? s.other : s.vocals;
  const steps = 42;
  const history = 1.85 + s.bloom * .65;
  const points = [];
  // A pitched lens follows the trajectory with a slight delay. Sample the
  // same authored curve for its footprint and for the visible filaments.
  for (let i = 0; i <= steps; i++) {
    const age = i / steps;
    const at = beat - age * history;
    const pose = track.position(at);
    const power = track.exposure(at)[partner];
    points.push({
      x: mid + span * pose[channel] * .01,
      y: floor - 18 - 6.85 * pose[channel + 1],
      age, power,
    });
  }
  const head = points[0], lag = points[7];
  const speed = clamp(Math.hypot((head.x - lag.x) / span * 8, (head.y - lag.y) / 182));
  const scale = Math.min(1.24, Math.sqrt(unit / 800)) * 1000;
  const size = scale * (.0105 + .004 * note + .0025 * s.strike + .003 * speed);
  const power = strength * (.7 + .5 * note + .13 * s.strike);
  return { head, lag, points, size, scale, power, speed, color: partner ? ember : ice };
}
type Flight = ReturnType<typeof path>;

function lightCone(c: Brush, f: Flight, stage: Stage, s: Lighting) {
  const { head: p, lag, scale, power, color } = f;
  if (power < .005) return;
  const y = stage.water ? floor : 832;
  const length = y - p.y;
  const tilt = Math.tanh((lag.x - p.x) * 6 / stage.span);
  const reach = Math.min(.38 * length, .15 * stage.span);
  const landing = p.x + reach * tilt;
  const width = Math.min(stage.span * .24, scale * .08 + length * (.21 + .15 * s.breath));
  const intensity = power * (.63 + .2 * s.bass);
  beam(c, p.x, p.y, landing, y, width * 1.85, color.gel, intensity * .42);
  beam(c, p.x, p.y, landing, y, width * .62, color.edge, intensity * .63);
  for (const side of [-1, 1]) {
    const target = landing + side * width * (.18 + .12 * s.bass);
    beam(c, p.x, p.y, target, y, width * .105, color.gel, intensity * (.22 + .46 * s.strike));
  }
  pool(c, landing, y, width * .96, 17, color.gel, power * .85);
  pool(c, landing, y, width * .41, 6, color.center, power * .81);
  pool(c, landing, y, width * .9, 94, color.gel, power * .33);
  if (stage.water) {
    pool(c, landing, floor + 75, width * .43, 186, color.edge, power * .28);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = color.edge;
    for (let j = 0; j < 54; j++) {
      const v = j / 54;
      c.globalAlpha = clamp(power * .74 * (1 - v));
      c.fillRect(landing + (seed(j) - .62) * width * (.14 + .45 * v), floor + v * 217,
        width * (.04 + .18 * seed(j + 11)), 1.4 + v * 3);
    }
    c.restore();
  }
}

// The wake is a bundle of tapering strands. Spread them across the local
// normal of the curve instead of drawing straight chords between poses.
function silk(c: Brush, f: Flight, beat: number) {
  const { points, color, scale, power, speed } = f;
  if (power < .015) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.lineCap = 'round';
  let nx = 0, ny = 0;
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i], v = q.age;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d < .05) continue;
    const oldX = nx, oldY = ny;
    const flare = Math.sin(v * Math.PI) * (1 - v * .48) * scale * .032;
    const width = flare * (.58 + .42 * Math.sin(beat * 1.7 - v * 6)) * Math.min(1, d * .45);
    nx = -dy / d * width;
    ny = dx / d * width;
    const light = Math.min(power, q.power) * (1 - v) ** 1.55;
    for (let layer = -2; layer <= 4; layer++) {
      const offset = layer < 0 ? 0 : (layer - 2) * .56;
      const weight = layer === -2 ? 35 : layer === -1 ? 13 : layer === 2 ? 3.7 : 1.45;
      c.lineWidth = scale * .001 * weight * (1 - .76 * v);
      c.globalAlpha = clamp(light * (layer === -2 ? .082 : layer === -1 ? .23 : layer === 2 ? 1 : .59));
      c.strokeStyle = layer < 0 ? color.gel : layer === 2 ? color.center : color.edge;
      c.beginPath();
      c.moveTo(p.x + oldX * offset, p.y + oldY * offset);
      c.lineTo(q.x + nx * offset, q.y + ny * offset);
      c.stroke();
    }
  }

  // Each mote has an absolute birth beat so trails survive scrubbing.
  for (let j = 0; j < 70; j++) {
    const id = Math.floor(beat * 50) - j, age = (beat * 50 - id) / 71;
    const sample = age * (points.length - 1), index = Math.floor(sample);
    const p = points[index], q = points[index + 1], u = sample - index;
    const radius = age * scale * (.043 + .065 * speed);
    const r = scale * (.0007 + .0022 * seed(id + 11)) * (1 - .6 * age);
    c.globalAlpha = clamp(Math.min(p.power, power) * (1 - age) * (.35 + speed));
    c.fillStyle = id % 2 ? color.edge : color.center;
    c.beginPath();
    c.arc(mix(p.x, q.x, u) + radius * (seed(id + 200) - .5),
      mix(p.y, q.y, u) + radius * (seed(id) - .65 + age * .55), r, 0, tau);
    c.fill();
  }
  c.restore();
}

function star(c: Brush, p: Point, size: number, color: Color, power: number) {
  if (power < .004) return;
  const { x, y } = p;
  pool(c, x, y, size * 12, size * 10, color.gel, power * .46);
  pool(c, x, y, size * 5, size * 5, color.gel, power * .9);
  pool(c, x, y, size * 2.4, size * 2.4, color.edge, power * 1.25);
  pool(c, x, y, size * 12.5, size * .35, color.edge, power);
  c.save();
  c.translate(x, y);
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = color.center;
  c.globalAlpha = clamp(power * 1.45);
  c.beginPath();
  c.arc(0, 0, size * .74, 0, tau);
  c.fill();
  c.globalAlpha = clamp(power * .76);
  for (let i = 0; i < 8; i++) {
    const length = size * (i % 4 === 0 ? 9 : i % 2 ? 2.85 : 4.8);
    c.beginPath();
    c.moveTo(0, -size * .15);
    c.lineTo(length, 0);
    c.lineTo(0, size * .15);
    c.fill();
    c.rotate(tau / 8);
  }
  c.restore();
}

// For the last release, the entire back line repeats the first solo leap
// in canon. Its takeoff, suspension and landing fan out from the center.
function reprise(c: Brush, s: Lighting, stage: Stage) {
  if (!s.bloom) return;
  const { mid, span, unit } = stage;
  const { bloom, strike, vocals, breath } = s;
  const { beat, duet } = s.cue;
  if (!duet) return;
  for (const side of [-1, 1]) {
    const color = side < 0 ? ice : ember;
    for (let j = 0; j < 28; j++) {
      const v = j / 27;
      const phase = (beat - duet.reprise - v * 3.6) * 1.12;
      const [dx, height] = duet.position(Math.min(8.5, Math.max(0, phase)));
      const x = mid + side * span * (.036 + v * .475) * (.56 + .44 * bloom) +
        side * span * .0016 * (dx + 16);
      const y = floor - (124 + height * 8.3 + 98 * vocals) * (1 - .5 * v ** 2);
      const shade = j % 4 ? color.gel : color.edge;
      const rise = clamp(phase + 1) * (1 - smooth(clamp((phase - 7.5) / 3)));
      const power = bloom * rise * (.62 + .24 * breath + .28 * strike);
      if (power <= .005) continue;
      const source = mid + side * span * (.018 + .106 * v);
      beam(c, source, floor, x, y, unit * (.018 + .011 * strike), shade, power * .95);
      pool(c, x, y, unit * .04, unit * .04, color.gel, power * .82);
      pool(c, x, y, unit * .009, unit * .009, color.center, power * 1.4);
      for (let k = 1; k <= 5; k++) {
        const decay = k / 6;
        pool(c, mix(x, source, decay * .18), mix(y, floor, decay * .18), unit * .004, unit * .004,
          color.edge, power * (1 - decay));
      }
    }
  }
}

export function dance(c: Brush, w: number, s: Lighting, skin: SkinId) {
  if (!s.cue.duet || (!s.ice && !s.ember)) return;
  const stage = layout(w, skin);
  const a = path(s, stage, 0), b = path(s, stage, 1);
  reprise(c, s, stage);
  // A local pocket of darkness keeps each lead legible against the banks.
  for (const f of [a, b]) {
    if (!f.power) continue;
    const { x, y } = f.head, r = f.scale * .182;
    const shade = c.createRadialGradient(x, y, 0, x, y, r);
    shade.addColorStop(0, '#030418ed');
    shade.addColorStop(.48, '#03041885');
    shade.addColorStop(1, '#03041800');
    c.save();
    c.globalAlpha = clamp(f.power);
    c.fillStyle = shade;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }
  for (const f of [a, b]) lightCone(c, f, stage, s);
  for (const f of [a, b]) silk(c, f, s.cue.beat);
  const separation = Math.hypot((a.head.x - b.head.x) / stage.span, (a.head.y - b.head.y) / 1000);
  const touch = smooth(clamp(1 - separation / .085)) * Math.min(a.power, b.power);
  if (touch > 0) {
    const x = (a.head.x + b.head.x) / 2, y = (a.head.y + b.head.y) / 2;
    pool(c, x, y, a.scale * .28, a.scale * .13, '#ffc778', touch * .5);
    pool(c, x, y, a.scale * .39, a.scale * .009, '#fff0c4', touch * .92);
  }
  for (const f of [a, b]) star(c, f.head, f.size * (1 + touch * .28), f.color, f.power);
}
