import { beam, pool, stageHaze } from '../stageLight';
import { deckHead, fixture, fixtureGel, shutter, sideHead, vocalHead, type Lighting } from './motion';
import { clamp, mix, mixColor, palettes, smooth, tau } from './score';
import { paintLaser } from './lasers';
import { floor, layout } from './stage';
import type { SkinId } from './skins';
import { reflectLights, sampleShore } from './water';

type Brush = CanvasRenderingContext2D;

function lens(c: Brush, x: number, y: number, size: number, tint: string, light: number) {
  if (light < .009) return;
  pool(c, x, y, size * 8, size * 7, tint, light * .76);
  pool(c, x, y, size * 12, size * 1.3, tint, light * .72);
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha = clamp(light * 2.8);
  c.fillStyle = tint;
  c.beginPath();
  c.ellipse(x, y, size, size * .78, 0, 0, tau);
  c.fill();
  c.globalAlpha = clamp(light * 1.24);
  c.fillStyle = '#fff9e7';
  c.beginPath();
  c.arc(x, y, size * .69, 0, tau);
  c.fill();
  c.restore();
}

// Two winches, a lattice and a luminous strip on each rigid bar. Cables
// stay plumb even when one end is hoisted well above the other.
function truss(c: Brush, x: number, y: number, width: number, angle: number, unit: number, tint: string, level: number) {
  const r = width * .5, h = Math.min(unit * .031, width * .21);
  c.beginPath();
  for (const side of [-1, 1]) {
    const px = x + side * r * .8 * Math.cos(angle);
    c.moveTo(px, 0);
    c.lineTo(px, y + side * r * .8 * Math.sin(angle));
  }
  c.lineWidth = 2.1;
  c.strokeStyle = '#222236';
  c.stroke();
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = '#080714';
  c.fillRect(-r, -h, width, h);
  c.strokeStyle = '#4d485e';
  c.lineWidth = Math.max(1, h * .062);
  c.beginPath();
  c.moveTo(-r, -h);
  c.lineTo(r, -h);
  c.moveTo(-r, 0);
  c.lineTo(r, 0);
  for (let j = 0; j <= 14; j++) c.lineTo(r - width * j / 14, j % 2 ? -h * .9 : -h * .09);
  c.stroke();
  pool(c, 0, -h, width * .92, h * 2.1, tint, level * .52);
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = tint;
  c.globalAlpha = clamp(level * .42);
  c.fillRect(-r, -h * 1.22, width, h * .5);
  c.globalAlpha = clamp(level * 1.65);
  c.fillRect(-r, -h * 1.09, width, h * .24);
  c.fillRect(-r, -h * .05, width, h * .09);
  c.fillStyle = '#fff8e8';
  c.globalAlpha = clamp((level - .3) * 1.18);
  for (let i = 0; i < 12; i++) c.fillRect(-r + width * i / 12, -h * 1.04, width * .078, h * .13);
  c.restore();
}

function housing(c: Brush, x: number, y: number, angle: number, size: number) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = '#060711';
  c.fillRect(-size, -size * 1.82, size * 2, size * 1.94);
  c.fillStyle = '#27243a';
  c.fillRect(-size, -size * .56, size * 2, size * .21);
  c.restore();
}

// A folded fan of light through the same lens. One face opens as the
// other turns edge-on. Fade both out in the haze, clear of the water.
function wing(c: Brush, x: number, y: number, end: number, bottom: number, span: number,
  color: string, edge: string, bank: number, power: number) {
  const dx = Math.min(end - x, span * .82);
  if (dx <= 0 || power < .003) return;
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.transform(dx, (bottom - y) * dx / (end - x), 0, 1, x, y);
  const roll = bank * 24;
  const width = 72 + 38 * (1 - bank * bank);
  function face(a: number, b: number, tint: string, opacity: number) {
    const light = c.createLinearGradient(0, 0, 1, 0);
    light.addColorStop(0, tint + '30');
    light.addColorStop(.16, tint + 'ac');
    light.addColorStop(.37 + .12 * bank, tint);
    light.addColorStop(.65, tint + '70');
    light.addColorStop(1, tint + '00');
    c.fillStyle = light;
    c.globalAlpha = clamp(power * opacity);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(1, a);
    c.lineTo(1, b);
    c.closePath();
    c.fill();
  }
  for (const sign of [-1, 1]) {
    const reach = sign * width * (1 - .54 * sign * bank);
    const brightness = .38 - .24 * sign * bank;
    face(roll, roll + reach, color, brightness * .5);
    face(roll, roll + reach * .72, color, brightness * .35);
    face(roll, roll + reach * .4, edge, brightness * .3);
  }
  face(roll - 5, roll + 5, edge, .67);
  c.restore();
}

export function lights(c: Brush, w: number, s: Lighting, skin: SkinId) {
  const { mid, span, unit, water } = layout(w, skin);
  const { phase, cue, pan, breath, bass, other, vocals, rig, climax } = s;
  const power = s.power * rig;
  const ambient = rig * (cue.figure.wipe ? 1 - smooth(clamp(cue.u / .86)) : 1);
  // Keep the unlit shoreline readable during quiet cues. Blackouts still
  // bring the entire scene down to the same level as the other venues.
  const shade = skin === 'nova' ? .22 : skin === 'echo' ? .34 : .46;
  c.fillStyle = 'rgba(1, 1, 10, ' + (.08 + (1 - ambient) * .61 + ambient * (1 - s.wash) * shade) + ')';
  c.fillRect(0, 0, w, 1000);
  const { gelFrom, figure, gelFade: fade } = cue;
  const shore = water ? sampleShore(c) : undefined;
  const old = palettes[gelFrom], next = palettes[figure.color];
  // Crossfade two physical gels. Only fixed palette entries reach Rock Show's
  // cached beam textures, even when scrubbing through a long dissolve.
  function shaft(x: number, y: number, end: number, bottom: number, width: number, gel: number, level: number, diffusion = 0) {
    if (old[gel] !== next[gel] && fade < 1) beam(c, x, y, end, bottom, width, old[gel], level * (1 - fade), bottom < y, diffusion);
    beam(c, x, y, end, bottom, width, next[gel], level * (old[gel] === next[gel] ? 1 : fade), bottom < y, diffusion);
  }
  const colors = next.map((color, i) => {
    if (old === next || fade === 1) return color;
    return mixColor(old[i], color, fade);
  });
  const spread = Math.min(span * .076, 97);
  const wide = smooth(clamp((s.power - .25) / .54)) * rig * s.wings;
  const deckExposure = 1 - .43 * wide;
  const aperture = smooth(clamp((s.floor.power - .25) / .54)) * smooth(clamp((s.floor.reach - .62) / .34));
  const swell = power * (.64 + .36 * breath) * s.wash;
  const waterline = water ? floor : 836;
  function landing(x: number, tint: string, level: number, width: number) {
    // Keep adjacent pools distinct when the entire deck is lit.
    const contact = level * deckExposure;
    pool(c, x, waterline, width * (1.28 - .34 * wide), 12, tint, contact);
    pool(c, x, waterline, width * .66, 47, tint, contact * .53);
  }

  for (const side of [-1, 1]) {
    pool(c, mid + side * span * .31, floor - 79, span * .35, 460, colors[0], shutter(cue, side * .31) * swell * (.18 + .46 * bass));
    pool(c, mid + side * span * .47, 420, span * .21, 540, colors[0], shutter(cue, side * .47) * wide * (.11 + .23 * other));
  }
  pool(c, mid + pan * span * .24, floor - 110, span * .4, 375, colors[1], shutter(cue, 0) * swell * (.12 + .22 * vocals));

  // Fixed side booms. The housings pivot, but their anchors never fly.
  for (const side of [-1, 1]) {
    if (!s.wings) continue;
    c.save();
    c.globalAlpha = s.wings * shutter(cue, side * .519);
    const rail = mid + side * span * .519;
    c.fillStyle = '#111122';
    c.fillRect(rail - .009 * unit, 409, .018 * unit, floor - 409);
    c.fillStyle = '#353148';
    c.fillRect(rail - side * unit * .008, 409, 1.8, floor - 409);
    c.restore();
    for (let i = 0; i < 5; i++) {
      const head = sideHead(s, side, i);
      const x = mid + head.x * span, target = mid + head.aim * span;
      const channel = i % 3 === 0 ? 1 : 0;
      const angle = Math.atan2(x - target, head.top - head.y);
      shaft(x, head.y, target, head.top, spread * .62, channel, head.strength);
      if (head.strength > .003) housing(c, x, head.y, angle, .013 * unit);
      lens(c, x, head.y, .008 * unit, colors[channel], head.strength * 1.6);
    }
  }

  // Bass lifts a second, low fan from each wing. Only the outer banks
  // open at first. Reserve the long cross-stage throws for the big lifts.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 11; j++) {
      const u = j / 10;
      const x = mid + side * span * (.463 - .094 * u);
      const end = mid + side * span * (.6 - u * (.38 + .52 * breath + .24 * aperture) + .09 * pan);
      const ridge = .5 + .5 * Math.cos(phase / 4 - j * .82);
      const level = shutter(cue, side * (.463 - .094 * u)) * rig * (.1 * s.wings + .9 * wide) *
        (.11 + 1.05 * s.floor.bass) * (.22 + .78 * ridge);
      const gel = j % 4 ? 0 : 1;
      shaft(x, floor, end, 262 - 309 * aperture, spread * (.44 + .19 * breath), gel, level);
      lens(c, x, floor, unit * .006, colors[gel], level * deckExposure);
    }
    landing(mid + side * span * .414, colors[0], shutter(cue, side * .414) * rig * (.15 * s.wings + wide) * (.26 + s.floor.bass), spread * 1.1);
  }

  // A travelling swell replaces the random-looking sixteenth-note banks.
  // Only the explicitly scored vocal pickups below flash from the deck.
  const beat = .5 + .5 * Math.cos(phase);
  const swellLevel = rig * s.floor.drums * (.34 + .38 * beat);
  for (let j = -12; j <= 12; j++) {
    const deck = deckHead(s, j);
    const u = j / 12, x = mid + span * u * .42;
    const running = .5 + .5 * Math.cos(phase / 2 - Math.abs(j) * .91);
    const level = deck.back * swellLevel * (.22 + .78 * running);
    const end = mid + span * (u * (.3 + .28 * breath) + pan * .2);
    const gel = j % 3 === 0 ? 2 : 1;
    shaft(x, floor, end, 587 - 158 * running - 145 * aperture, spread * .55, gel, level);
    lens(c, x, floor, unit * .009, colors[gel], level * deckExposure);
    if (climax > 0) {
      const spreadX = .56 + .24 * breath;
      shaft(mid + span * u * .18, floor, mid + span * u * spreadX, -50, spread * .31, j % 2 ? 1 : 0,
        shutter(cue, u * .18) * rig * climax * (.36 + .38 * running + .18 * swellLevel));
    }
    // Light the fountains from the same gels as the fixtures above them.
    if (skin === 'echo' && j % 2 === 0 && deck.water) {
      const height = (94 + 365 * aperture + 82 * breath) * (.53 + .47 * running);
      const intensity = deck.water * power * (.22 + .53 * swellLevel + .33 * s.floor.other);
      const tint = colors[j === 0 ? 2 : Math.abs(j) <= 6 ? 1 : 0];
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = tint;
      for (let k = 0; k < 44; k++) {
        const v = k / 44;
        const dx = span * v * (-.13 * u + .033 * pan);
        const y = floor - 4 * height * v * (1 - v);
        c.globalAlpha = clamp(intensity * (.65 + .35 * Math.cos(phase - v * tau * 3)));
        c.fillRect(x + dx, y, unit * .003, 3 + 8 * Math.abs(1 - 2 * v));
      }
      c.restore();
      landing(x, tint, intensity, spread * .55);
    }
    const lip = water ? floor + 3 : 870;
    const px = mid + span * u * .48;
    // One row answers the syllables together. Keep the glints low enough
    // to read against the water even as the overhead lamps change color.
    if (s.footlights && Math.abs(j) <= 4) {
      const glow = s.footlights * (.63 - .04 * Math.abs(j));
      const tint = '#ffda91';
      beam(c, px, lip, px + span * u * .08, lip - 168, spread * .46, tint, glow * .74, true);
      lens(c, px, lip, unit * .008, tint, glow);
      landing(px, tint, glow * .44, spread * .44);
    }
    const lipTint = colors[j % 3 === 0 ? 2 : 1];
    const punch = deck.lip * swellLevel * (.18 + .82 * running) * deckExposure;
    lens(c, px, lip, unit * .008, lipTint, punch);
    c.save();
    c.globalAlpha = clamp(punch * 1.42);
    c.fillStyle = lipTint;
    c.fillRect(px - span * .014, lip - 3, span * .028, 6);
    c.restore();
  }

  // Keep the solo the same amber as the laser landing. In the ensemble
  // the vocal fan shares the roof's secondary color and center highlight.
  const solo = s.amberSolo !== undefined;
  const halo = solo ? '#ff8216' : colors[1], core = solo ? '#ffefbb' : colors[2];
  for (let i = -6; i <= 6; i++) {
    const head = vocalHead(s, i);
    if (!head.strength) continue;
    const start = mid + span * head.x, end = mid + span * head.aim;
    const blade = spread * (.46 + .12 * breath) * head.width;
    const level = head.strength * (1 - .4 * power) * (i % 2 ? .68 : 1);
    if (solo) {
      beam(c, start, floor, end, head.y, blade * 1.31, halo, level * .55, true);
      beam(c, start, floor, end, head.y, blade * .32, core, level * .83, true);
    } else {
      shaft(start, floor, end, head.y, blade * 1.31, 1, level * .5);
      shaft(start, floor, end, head.y, blade * .32, 2, level * .78);
    }
    lens(c, start, floor, unit * .0052, core, level * .61 * deckExposure);
  }
  const voice = vocalHead(s, 0).strength;
  pool(c, mid, floor - 69, span * .16, 175, halo, voice * .29);
  landing(mid, halo, voice * .4, span * .1);

  // Project every housing from its own rigid bar. In panoramic mixer
  // strips, foreshorten vertical rotation to keep the ends in the frame.
  for (let b = -3; b <= 3; b++) {
    const center = fixture(s, b, 0, waterline - unit * .022);
    const x = mid + span * center.x;
    const tilt = center.tilt * Math.min(1, 1700 / span);
    const gel = fixtureGel(s, b, 0);
    const laser = s.lasers?.fans.find(fan => fan.bank === b);
    c.save();
    // Let the lenses and LED strip flash without blinking the steel and cables.
    let heldBar = Math.min(.46, center.strength * 1.6);
    if (b === 0) heldBar = mix(.56 * (1 - s.drift), heldBar, s.flight && s.flightLevel ? s.flight.amount : 0);
    if (s.bells?.bank === b && other > 0) {
      heldBar = .32 * smooth(clamp(Math.min(s.bells.age - .5, 4 - s.bells.age) * 3));
    }
    const light = laser?.level ?? 0;
    c.globalAlpha = Math.max(light, mix(clamp(center.strip * 3 + center.strength), heldBar, s.still));
    truss(c, x, center.y, span * .124, tilt, unit, laser?.tint ?? colors[gel], center.strip + light * .13);
    c.restore();
    for (let i = -2; i <= 2; i++) {
      const head = i === 0 ? center : fixture(s, b, i);
      const dx = span * (head.x - center.x);
      const origin = x + dx * Math.cos(tilt);
      const top = head.y + dx * Math.sin(tilt) + unit * .022;
      if (i === 0 && laser) {
        const target = mid + span * laser.aim;
        const scan = target + span * laser.width * laser.scan;
        housing(c, origin, top, Math.atan2(origin - target, waterline - top), unit * .011);
        paintLaser(c, laser, origin, top, target, waterline, span, bass);
        lens(c, origin, top, unit * .009, laser.tint, light * (1 + .35 * laser.accent));
        landing(scan, laser.tint, light * (.48 + .37 * laser.accent), spread * .61);
        landing(target, laser.tint, light * .26, spread * .46);
        continue;
      }
      const end = mid + span * head.aim;
      const channel = i === 0 ? gel : fixtureGel(s, b, i);
      const tint = colors[channel];
      const angle = Math.atan2(origin - end, waterline - top);
      if (head.strength > .003) housing(c, origin, top, angle, unit * .011);
      const level = head.strength * (1 - .23 * wide);
      shaft(origin, top, end, waterline, spread * head.width * (1 - .28 * wide), channel, level, head.diffusion);
      if (head.diffusion && s.flight && s.flightLevel) {
        const bank = Math.sin(phase / 3.8 - b * .62);
        const glow = level * s.flight.travel ** 4 * (.12 + 1.1 * s.flight.unfold);
        wing(c, origin, top, end, waterline, span, tint, colors[b === 1 ? 0 : 2], bank, glow);
      }
      landing(end, tint, level * .52, spread * head.width * .85);
      lens(c, origin, top, unit * .0085, tint, level * 1.06);
      if (i === 0) pool(c, origin, top, span * .11, 145, tint, level * .24);
    }
  }
  if (shore) reflectLights(c, shore, w, cue.time, skin === 'echo');
  stageHaze(c, w, floor, 0);
}
