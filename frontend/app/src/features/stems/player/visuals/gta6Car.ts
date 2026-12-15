import { glow } from './cinema/foreground';

type Point = [number, number];
type Paint = string | CanvasGradient;

// Sample the lane in world space. A screen-space slope would tilt the
// bumper like a steering wheel instead of aiming the nose down the lane.
export function roadHeading(offset: (z: number) => number, axle: number, lookAhead: number) {
  return Math.atan2(offset(axle + lookAhead) - offset(axle), lookAhead);
}

// Local dimensions in cm, origin on the road at the rear axle. Rotate
// the rigid body about that axle, then divide by each point's own depth.
export function coupeProjection(yaw: number, horizonDistance: number) {
  const sin = Math.sin(yaw),
    cos = Math.cos(yaw);
  const focal = Math.max(1520, horizonDistance * 5.65);
  return (x: number, y: number, z: number): Point => {
    const depth = z * cos - x * sin;
    const scale = focal / (focal + depth);
    return [(x * cos + z * sin) * scale, -(y + (horizonDistance * depth) / focal) * scale];
  };
}

type CoupeView = {
  x: number;
  y: number;
  horizon: number;
  halfWidth: number;
  yaw: number;
  zoom: boolean;
  bass: number;
  beat: number;
  other: number;
  travel: number;
};

export function drawCoupe(c: CanvasRenderingContext2D, view: CoupeView) {
  const { x, y, horizon, halfWidth, yaw, zoom, bass, beat, other, travel } = view;
  const scale = halfWidth / 100;
  const p = coupeProjection(yaw, (y - horizon) / scale);
  const near = yaw > 0 ? 1 : -1;
  const sides = [-near, near];
  const shadow = '#060616';
  const glint = 0.5 + 0.5 * Math.cos((travel * Math.PI) / (zoom ? 24 : 12));
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  function paint(color: Paint) {
    c.fillStyle = color;
    c.fill();
  }
  function panel(color: Paint, ...points: Point[]) {
    c.beginPath();
    c.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) c.lineTo(...points[i]);
    c.closePath();
    paint(color);
  }
  function line(color: Paint, width: number, a: Point, b: Point, ...points: Point[]) {
    c.beginPath();
    c.moveTo(...a);
    c.lineTo(...b);
    for (const point of points) c.lineTo(...point);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function sheen(top: number, bottom: number, ...colors: string[]) {
    const g = c.createLinearGradient(0, top, 0, bottom);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }

  // Contact shadow and light spill follow the same footprint as the wheels.
  const ground = p(0, 0, 63),
    length = p(0, 0, 245),
    width = p(126, 0, 63);
  c.save();
  c.transform(width[0] - ground[0], width[1] - ground[1], length[0] - ground[0], length[1] - ground[1], ...ground);
  const pool = c.createRadialGradient(0, 0, 0, 0, 0, 1.26);
  pool.addColorStop(0, '#030316f0');
  pool.addColorStop(0.71, '#020117da');
  pool.addColorStop(1, '#00021500');
  c.fillStyle = pool;
  c.fillRect(-1.3, -1.3, 2.6, 2.6);
  c.restore();
  c.save();
  c.translate(...p(0, 0, -24));
  c.scale(1, 0.19);
  glow(c, 0, 0, 173, '#12cfff', bass * (zoom ? 1.55 : 0.72));
  c.restore();
  const coat = sheen(-116, -1, '#fed6bd', '#644483', zoom ? '#bb419a' : '#897aa5', '#2c193e', '#0e1029');
  const glass = sheen(-121, -73, '#a389ba', '#433268', '#151630', '#0a0d24');
  const rim = zoom ? '#ffb7ed' : '#ffdbca';
  const cool = zoom ? '#68ceff' : '#9c97eb';

  // Tire treads, outside faces and reflective rims. The near wheel only
  // reveals its sidewall once the camera clears the outside of the tire.
  function tire(side: number, z: number) {
    const a = side * 96,
      b = side * 69;
    panel(
      shadow,
      p(a, 2, z - 12),
      p(a, 13, z - 25),
      p(a, 43, z - 25),
      p(b, 47, z - 25),
      p(b, 3, z - 12),
      p(b + side * 4, 0, z),
      p(a - side * 4, 0, z),
    );
  }
  function rimFace(side: number, z: number) {
    const a = side * 96;
    const center = p(a, 30, z),
      edge = p(a, 30, z + 30),
      top = p(a, 60, z);
    const u = edge[0] - center[0],
      v = edge[1] - center[1],
      rise = top[1] - center[1];
    if (side * u <= 0) return;
    c.save();
    c.transform(u, v, 0, rise, ...center);
    for (const [radius, color] of [
      [1, shadow],
      [0.76, '#565070'],
      [0.65, '#16122c'],
      [0.48, '#79738f'],
      [0.37, '#251f40'],
    ] as const) {
      c.beginPath();
      c.arc(0, 0, radius, 0, Math.PI * 2);
      paint(color);
    }
    c.restore();
  }
  const sidePaint = sheen(-117, -19, '#826691', '#472e64', '#b36a91', '#321943', '#101124');
  // A continuous shell behind the glazing closes the B-pillars even at
  // maximum steering. The near sill overlaps the far tread.
  panel('#141027', p(-90, 17, -12), p(-95, 57, 242), p(95, 57, 242), p(90, 17, -12));
  for (const side of sides) {
    const q = (x: number, y: number, z: number) => p(side * x, y, z);
    tire(side, 251);
    tire(side, 0);
    c.beginPath();
    c.moveTo(...q(94, 11, -22));
    c.lineTo(...q(94, 10, 298));
    c.quadraticCurveTo(...q(103, 64, 315), ...q(88, 70, 240));
    c.quadraticCurveTo(...q(61, 111, 170), ...q(48, 106, 128));
    c.lineTo(...q(17, 70, 15));
    c.lineTo(...q(81, 31, -53));
    paint(sidePaint);
    panel('#321a44', q(96, 58, 224), q(97, 54, 40), q(95, 15, 9), q(88, 22, 87));
    line(side === 1 ? rim : cool, 1.6, q(96, 57, 288), q(92, 64, 181), q(99, 62, 17));
    line(cool, 1.6, q(95, 12, 245), q(95, 12, 8));
    panel('#1d102b', q(97, 48, 75), q(94, 50, 152), q(92, 25, 123), q(98, 18, 55));
    line('#965994', 1.3, q(98, 18, 55), q(94, 30, 122), q(94, 50, 152));
    rimFace(side, 251);
    rimFace(side, 0);
    // Side windows and mirrors, well forward of the engine cover.
    c.beginPath();
    c.moveTo(...q(71, 73, 40));
    c.lineTo(...q(51, 102, 120));
    c.quadraticCurveTo(...q(62, 109, 170), ...q(83, 73, 223));
    paint(glass);
    line('#b38ca8', 1.2, q(71, 73, 40), q(83, 73, 223));
    line('#342040', 5, q(65, 74, 173), q(112, 78, 187));
    panel(coat, q(104, 83, 186), q(124, 85, 186), q(128, 80, 185), q(120, 75, 185), q(106, 76, 185));
    line(rim, 1.5, q(108, 83, 186), q(124, 85, 186));
  }

  // Fastback roof, wrap-around glass and slatted engine cover.
  c.beginPath();
  c.moveTo(...p(-89, 66, 5));
  c.bezierCurveTo(...p(-57, 113, 132), ...p(-69, 112, 142), ...p(0, 113, 154));
  c.bezierCurveTo(...p(69, 112, 142), ...p(57, 113, 132), ...p(89, 66, 5));
  paint(coat);
  c.beginPath();
  c.moveTo(...p(-72, 70, 18));
  c.lineTo(...p(-55, 103, 119));
  c.quadraticCurveTo(...p(0, 111, 133), ...p(55, 103, 119));
  c.lineTo(...p(72, 70, 18));
  paint(glass);
  panel('#17152e', p(-49, 95, 90), p(49, 95, 90), p(65, 69, 0), p(-65, 69, 0));
  for (let i = 0; i < 6; i++) {
    const a = 48 + 2.6 * i,
      y = 94 - i * 4.5,
      z = 87 - 15 * i;
    line('#59496b', 1.35, p(-a, y, z), p(a, y, z));
  }
  // Paint the far haunch first. Both edges terminate on the rear fascia.
  for (const side of sides) {
    const q = (x: number, y: number, z: number) => p(side * x, y, z);
    c.beginPath();
    c.moveTo(...q(46, 71, -45));
    c.bezierCurveTo(...q(75, 80, 45), ...q(54, 97, 108), ...q(50, 103, 122));
    c.quadraticCurveTo(...q(77, 90, 68), ...q(91, 75, 30));
    c.quadraticCurveTo(...q(108, 68, 8), ...q(99, 39, -43));
    c.lineTo(...q(92, 22, -42));
    c.lineTo(...q(51, 36, -53));
    paint(coat);
    panel(
      side === 1 ? '#e793bc' : '#867bcc',
      q(57, 97, 105),
      q(82, 76, 29),
      q(97, 69, 0),
      q(85, 68, -47),
      q(67, 73, 12),
    );
    line(side === 1 ? rim : cool, 2, q(54, 101, 113), q(76, 80, 40), q(95, 70, 5));
    glow(c, ...q(81, 72, 11), 29, side === 1 ? '#ff797c' : '#6a94ff', 0.13 + 0.2 * glint + other * 0.25);
  }
  panel(coat, p(-97, 71, -42), p(-72, 73, 13), p(72, 73, 13), p(97, 71, -42));
  panel('#211633', p(-66, 72, 7), p(66, 72, 7), p(56, 69, -47), p(-56, 69, -47));
  for (let i = 0; i < 3; i++)
    line('#58405b', 1.6, p(-60 + i * 3, 72 - i, -6 - 15 * i), p(60 - i * 3, 72 - i, -6 - 15 * i));

  // Curved rear lip, black light panel, bumper and lower diffuser.
  const rear = (x: number, y: number) => p(x, 9 + y * 0.94, -54 + 0.0012 * x * x);
  const finish = sheen(-69, -2, '#c7a5cc', '#644274', '#42274b', '#151226', '#080718');
  panel(
    finish,
    rear(-98, 66),
    rear(0, 67),
    rear(98, 66),
    rear(99, 39),
    rear(93, 16),
    rear(65, 12),
    rear(-65, 12),
    rear(-93, 16),
    rear(-99, 39),
  );
  panel(
    '#0c0b20',
    rear(-96, 62),
    rear(0, 62),
    rear(96, 62),
    rear(91, 43),
    rear(60, 38),
    rear(0, 41),
    rear(-60, 38),
    rear(-91, 43),
  );
  line(rim, 1.6, rear(-96, 66), rear(0, 67), rear(96, 66));
  line('#812844', 1.5, rear(-69, 53), rear(0, 53), rear(69, 53));
  panel(
    '#07081a',
    rear(-91, 32),
    rear(-55, 29),
    rear(-30, 33),
    rear(30, 33),
    rear(55, 29),
    rear(91, 32),
    rear(85, 16),
    rear(56, 9),
    rear(-56, 9),
    rear(-85, 16),
  );
  for (const side of sides) {
    const q = (x: number, y: number) => rear(side * x, y);
    panel('#ff244e', q(13, 56), q(93, 59), q(88, 49), q(64, 46), q(84, 52), q(35, 50));
    line('#ffe6d2', 2.1, q(19, 55), q(90, 58), q(86, 52));
    for (let i = 0; i < 7; i++) {
      const x = 40 + 6 * i;
      line('#ff506a', 1.85, q(x, 48), q(x + 2, 50));
    }
    glow(c, ...q(65, 54), 48, '#ff1031', 0.25 + 0.55 * beat);
    line('#c27598', 1.5, q(94, 39), q(71, 34), q(38, 35));
    for (let j = 0; j < 4; j++) {
      const x = 11 + 12 * j;
      panel('#33304a', q(x, 25), q(x + 3, 24), q(x + 4, 9), q(x, 10));
    }
    const pipe = q(75, 22);
    c.beginPath();
    c.ellipse(...pipe, 12, 5, -yaw * 0.2, 0, Math.PI * 2);
    paint('#030411');
    c.strokeStyle = '#867689';
    c.lineWidth = 1.8;
    c.stroke();
    if (zoom && bass > 0.01) {
      // Exhaust follows the car's backward axis, diverging in perspective.
      const end = p(side * 75, 15, -115 - 212 * bass);
      const jet = c.createLinearGradient(...pipe, ...end);
      jet.addColorStop(0, '#fff7fd');
      jet.addColorStop(0.15, '#50dcffcd');
      jet.addColorStop(0.54, '#6744ff6e');
      jet.addColorStop(1, '#861bff00');
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.min(1, bass * 1.55);
      panel(jet, q(64, 22), q(86, 22), end);
      glow(c, ...pipe, 26, '#47bcff', bass);
      c.restore();
    }
  }
  panel('#dcc6b8', rear(-15, 40), rear(15, 40), rear(15, 27), rear(-15, 27));
  const l = rear(-15, 40),
    r = rear(15, 40),
    b = rear(-15, 27);
  c.transform((r[0] - l[0]) / 30, (r[1] - l[1]) / 30, (b[0] - l[0]) / 13, (b[1] - l[1]) / 13, ...l);
  c.fillStyle = '#211632';
  c.font = 'bold 8px monospace';
  c.textAlign = 'center';
  c.fillText('KTV420', 15, 9.5);
  c.restore();
}
