import { clamp, mix, mixColor, smooth, tau } from './score';

type Fan = {
  bank: number; aim: number; width: number; level: number; tint: string;
  scan: number; accent: number; chase?: number;
};
type Pose = [aim: number, halfWidth: number, level: number];

// Beats from the bridge downbeat. The heads live on bars -2, +2 and 0.
// A closed fan becomes a single filament. Leave its motor running in the
// dark so the next entrance can start from a different side of the stage.
const moves: [beat: number, left: Pose, right: Pose, center: Pose][] = [
  [-1,  [.12, 0, 0],      [-.38, 0, 0],      [0, 0, 0]],
  [0,   [.37, .035, 1],   [-.38, 0, 0],      [0, 0, 0]],
  [1.5, [.21, .18, .85],  [-.34, 0, 0],      [0, 0, 0]],
  [2,   [.15, .2, .8],    [-.31, .03, 1],    [0, 0, 0]],
  [4,   [.23, .23, 1],    [-.17, .28, .95],  [0, 0, 0]],
  [6,   [.28, .11, .76],  [.09, .31, .91],   [0, 0, 0]],
  [8,   [-.27, .07, 1],   [.27, .07, 1],     [0, 0, 0]],
  [10,  [-.14, .33, .94], [.33, .1, .57],    [0, 0, 0]],
  [12,  [.29, .15, .8],   [-.15, .3, 1],     [0, 0, 0]],
  [15,  [.39, .05, .91],  [-.34, .08, .78],  [0, 0, 0]],
  [16,  [.08, .39, 1],    [-.18, .24, 1],    [0, 0, 0]],
  [19,  [-.17, .29, .85], [-.3, .14, .82],   [0, 0, 0]],
  [20,  [.06, 0, .75],    [.06, 0, .75],     [.06, 0, 0]],
  [21,  [.04, 0, 0],      [.04, 0, 0],       [.04, 0, 1]],
  [22,  [.37, 0, 0],      [-.37, 0, 0],      [0, .15, 1]],
  [24,  [.29, .16, .95],  [-.26, .2, .95],   [0, .39, .56]],
  [26,  [.13, .3, .92],   [-.07, .18, .7],   [-.28, .1, 0]],
  [28,  [-.21, .25, 1],   [.21, .25, 1],     [.32, 0, 0]],
  [30,  [-.27, .1, .72],  [.36, .08, .8],    [.11, .29, .88]],
  [32,  [.27, .19, 1],    [-.27, .19, 1],    [0, .075, .9]],
  [35,  [.39, .07, .75],  [-.39, .07, .75],  [0, .44, .84]],
  [36,  [.01, .45, 1],    [-.01, .45, 1],    [0, 0, 0]],
  [39,  [-.25, .19, .87], [.25, .19, .87],   [0, 0, 0]],
  [40,  [0, .15, 1],      [0, .15, 1],       [0, 0, 0]],
  [43,  [0, 0, .85],      [0, 0, .85],       [0, 0, 0]],
  [44,  [0, 0, 0],        [0, 0, 0],         [0, 0, 0]],
  [44.25, [0, 0, 0],      [0, 0, 0],         [0, 0, 0]],
];

// 44 beats give exactly 16 passes through the eleven teeth of a fan.
// Follow projector IDs, so a crossing never changes the order.
const relay = [-2, 2, -2, 2, -2, 2, -2, 2, 0, -2, 2, 0, -2, 2, -2, 2];

export function lasersAt(beat: number | undefined, drums: number, other: number) {
  if (beat === undefined || beat <= moves[0][0]) return;
  const index = moves.findIndex(row => row[0] > beat);
  if (index < 0) return;
  const a = moves[index - 1], b = moves[index];
  const u = smooth((beat - a[0]) / (b[0] - a[0]));
  const violet = smooth(clamp((beat - 8) / 8));
  const rose = smooth(clamp((beat - 21) / 4));
  const gold = smooth(clamp((beat - 34) / 8));
  const left = mixColor(mixColor('#12ffb6', '#5880ff', violet), '#ff328d', rose);
  const right = mixColor(mixColor('#16caff', '#c25bff', violet), '#ff693c', rose);
  const phase = beat * tau / 4;
  // Only the quarter-note grid opens the accent. Hold for about 40 ms,
  // then release before the first sixteenth, even on a busy drum fill.
  const tick = Math.floor((beat + 1e-9) * 4);
  const count = Math.floor(tick / 4);
  const drive = clamp(drums * 4);
  const pulse = count < 0 ? 0 : drive * (1 - smooth(clamp((beat - count - .06) / .18)));
  // The right and center filaments meet during the gold handoff.
  // Follow the brighter emitter as it takes over halfway through beat 20.
  const carrier = tick >= 20.5 * 4 && tick < 22 * 4 ? 0 : relay[Math.floor(tick / 11)];
  const sideUnison = smooth(clamp(Math.min(beat - 22, 31 - beat)));
  const fans: Fan[] = [];
  function add(channel: 1 | 2 | 3, bank: number, tint: string) {
    const from = a[channel], to = b[channel];
    const level = mix(from[2], to[2], u);
    if (level < .001) return;
    // Trade the lead, then let the returning sides breathe together for
    // eight counts. Lower the light between hits without moving a head.
    const lead = count % 2 ? bank >= 0 : bank <= 0;
    const together = bank === 0 ? 0 : sideUnison;
    fans.push({ bank, tint, aim: mix(from[0], to[0], u), width: mix(from[1], to[1], u),
      level: level * (.91 + .09 * other) * (1 - .21 * together * (drive - pulse)),
      scan: Math.cos(phase + bank * tau / 8), accent: pulse * (lead ? 1 : .68 + .32 * together),
      chase: drums > 0 && bank === carrier ? tick % 11 - 5 : undefined });
  }
  add(1, -2, mixColor(left, '#ffae38', gold));
  add(2, 2, mixColor(right, '#ffdb74', gold));
  add(3, 0, '#ffda72');
  // Hold darkness across the rounded House out boundary, then let the
  // first sliver of the vocal fan through over a sixteenth.
  const amount = smooth(clamp(Math.min((beat + 1) / .8, (44.25 - beat) * 4)));
  return { amount, fans };
}

// Stroke a whole comb in one pass per layer. Adjacent rays then share one
// bright emitter without stacking eleven additive halos at the lens.
export function paintLaser(c: CanvasRenderingContext2D, fan: Fan, x: number, y: number,
  end: number, floor: number, span: number, bass: number) {
  const { width, level, tint, scan, accent, chase } = fan;
  const half = width * span;
  const core = Math.max(1.8, 960 / c.canvas.height);
  const open = smooth(clamp(width / .07));
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(end - half, floor);
  c.lineTo(end + half, floor);
  const sheet = c.createLinearGradient(0, y, 0, floor);
  sheet.addColorStop(0, tint);
  sheet.addColorStop(1, tint + '22');
  c.fillStyle = sheet;
  c.globalAlpha = level * (.15 + .05 * bass + .06 * accent);
  c.fill();
  const segment = (u: number) => {
    c.moveTo(x, y);
    c.lineTo(end + u * half, floor);
  };
  const stroke = (color: string, weight: number, power: number) => {
    c.strokeStyle = color;
    c.lineWidth = weight;
    c.globalAlpha = clamp(power * level);
    c.stroke();
  };
  // Resolve the finer teeth as the fan opens, so narrow rakes stay legible.
  function comb(start: number, strength: number) {
    if (!strength) return;
    c.beginPath();
    c.fillStyle = tint;
    c.globalAlpha = level * strength * .68;
    for (let i = -start; i <= start; i += 2) {
      if (i === 0) continue;
      segment(i / 5);
      c.fillRect(end + i * half / 5 - core * 2, floor - core * .5, core * 4, core);
    }
    stroke(tint, core * 6, strength * .07);
    stroke(tint, core * 2.5, strength * .21);
    stroke(tint, core, strength * (.74 + .15 * accent));
  }
  comb(5, open);
  comb(4, smooth(clamp(width / .175)));
  c.beginPath();
  segment(0);
  stroke(tint, core * 3.5, .3);
  stroke(tint, core, .95);
  // The continuous scan becomes a softer wash as the fan opens. Its
  // reflection still glides instead of jumping with the sixteenths.
  c.beginPath();
  segment(scan);
  stroke(tint, core * 9, (.12 + .19 * accent) * (1 - .48 * open));
  stroke(tint, core * 3, .4 - .21 * open);
  stroke(tint, core * (1.45 + .6 * accent), 1 - .36 * open);
  stroke('#fffce6', core * (.55 + .4 * accent), (.42 + .57 * accent) * (1 - .92 * open));
  // Catch one existing ray across the room. No extra sweep or moving
  // endpoint, just a narrow ivory core passing to the next tooth.
  if (chase !== undefined) {
    c.beginPath();
    segment(chase / 5);
    stroke(tint, core * 7, .115);
    stroke(tint, core * 2.45, .41);
    stroke('#fffce6', core * 1.12, .69);
  }
  c.restore();
}
