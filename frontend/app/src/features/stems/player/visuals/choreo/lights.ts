import { beam, pool, stageHaze } from '../stageLight';
import { seed } from '../stemScene';
import { fixture, type Lighting } from './motion';
import { clamp, mix, palettes, smooth, tau } from './score';
import { floor, layout } from './stage';
import { skins, type SkinId } from './skins';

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
  c.globalAlpha = clamp(light * 1.85);
  c.fillStyle = '#fff9e7';
  c.beginPath();
  c.arc(x, y, size * .69, 0, tau);
  c.fill();
  c.restore();
}

function truss(c: Brush, x: number, y: number, width: number, tilt: number, unit: number, tint: string, level: number) {
  c.save();
  c.translate(x, y - unit * .026);
  c.transform(1, tilt, 0, 1, 0, 0);
  const r = width * .5;
  c.beginPath();
  for (const side of [-1, 1]) {
    c.moveTo(side * r * .74, 0);
    c.lineTo(side * r * .74, -630);
  }
  c.lineWidth = 1.7;
  c.strokeStyle = '#131323';
  c.stroke();
  c.fillStyle = '#060610';
  c.fillRect(-r, -unit * .013, width, unit * .024);
  c.strokeStyle = '#35344b';
  c.beginPath();
  for (let j = 0; j <= 16; j++) c.lineTo(-r + width * j / 16, j % 2 ? unit * .007 : -unit * .01);
  c.stroke();
  c.fillStyle = tint;
  c.globalAlpha = clamp(level);
  c.fillRect(-r, -.014 * unit, width, .0045 * unit);
  c.restore();
}

export function lights(c: Brush, w: number, s: Lighting, skin: SkinId) {
  const { mid, span, unit, water } = layout(w, skin);
  const { phase, cue, pan, breath, bass, strike, other, vocals, pulse, rig, bloom } = s;
  const power = s.power * rig;
  if (cue.duet) {
    // Let the venue recede with the house lights, especially for the held
    // breath before the last chorus and the final unaccompanied voice.
    c.fillStyle = 'rgba(1, 1, 10, ' + (.14 + (1 - rig) * (.64 - .35 * Math.max(s.ice, s.ember))) + ')';
    c.fillRect(0, 0, w, 1000);
  }
  const { previous, figure, fade } = cue;
  const house = skins.find(item => item.id === skin)!.colors;
  const old = palettes[previous.color], next = palettes[figure.color];
  // Crossfade two physical gels. Only fixed palette entries reach Rock Show's
  // cached beam textures, even when scrubbing through a long dissolve.
  function shaft(x: number, y: number, end: number, bottom: number, width: number, gel: number, level: number) {
    if (old !== next && fade < 1) beam(c, x, y, end, bottom, width, old[gel], level * (1 - fade));
    beam(c, x, y, end, bottom, width, next[gel], level * (old === next ? 1 : fade));
  }
  const colors = next.map((color, i) => {
    if (old === next || fade === 1) return color;
    const channels = [1, 3, 5].map(k => Math.round(mix(parseInt(old[i].slice(k, k + 2), 16),
      parseInt(color.slice(k, k + 2), 16), fade)).toString(16).padStart(2, '0'));
    return '#' + channels.join('');
  });
  const spread = Math.min(span * .076, 97);
  const wide = smooth(clamp((s.power - .26) / .52)) * rig * (1 - .45 * bloom);
  const climax = cue.duet ? bloom : smooth(clamp((power - .84) / .14));
  const swell = power * (.64 + .36 * breath);
  const waterline = water ? floor : 836;
  function landing(x: number, tint: string, level: number, width: number) {
    pool(c, x, waterline, width * 1.4, 12, tint, level);
    pool(c, x, waterline, width * .66, water ? 198 : 47, tint, level * .53);
    if (!water || level < .05) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = tint;
    for (let j = 0; j < 22; j++) {
      const v = (j + seed(j)) / 22;
      c.globalAlpha = clamp(level * (1 - v) * .54);
      c.fillRect(x + width * (seed(j * 13 + 1) - .64), floor + v * 212, width * (.08 + .51 * seed(j + 3)), 1 + v * 3);
    }
    c.restore();
  }

  for (const side of [-1, 1]) {
    pool(c, mid + side * span * .31, floor - 79, span * .35, 460, colors[0], swell * (.18 + .46 * bass));
    pool(c, mid + side * span * .47, 420, span * .21, 540, house[0], wide * (.11 + .23 * other));
  }
  pool(c, mid + pan * span * .24, floor - 110, span * .4, 375, colors[1], swell * (.16 + .46 * vocals));

  // Pairs of floor fans breathe against the overhead banks. The low end
  // pushes a travelling ridge of light through the fan on each attack.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 13; j++) {
      const u = j / 12;
      const x = mid + side * span * (.446 - .064 * u);
      const end = mid + side * span * (.58 - u * (.54 + .58 * breath + .19 * bass) + .09 * pan);
      const energy = .5 + .5 * Math.cos(phase / 4 - j * .82 + bass * 1.5);
      const level = wide * (.29 + .66 * bass + .24 * strike) * (.26 + .74 * energy);
      const gel = j % 4 ? 0 : 1;
      shaft(x, floor, end, -30, spread * (.47 + .18 * bass), gel, level);
      if (j % 3 === 0) lens(c, x, floor, unit * .007, colors[gel], level);
    }
    landing(mid + side * span * .414, colors[0], wide * (.46 + bass), spread * 1.1);
  }

  // Backline footlights punctuate drum attacks. During the final release
  // these open out past the proscenium in a second, very wide starburst.
  for (let j = -12; j <= 12; j++) {
    const u = j / 12, x = mid + span * u * .42;
    const running = .5 + .5 * Math.cos(phase / 2 - Math.abs(j) * .91);
    const flash = power * (.1 + wide * .9) * (1 - bloom * .65) * (.1 + strike * 1.65) * (.24 + running * .76);
    const gel = j % 3 === 0 ? 2 : 1;
    const end = mid + span * (u * (.3 + .29 * breath) + pan * .27);
    shaft(x, floor, end, 365 - 165 * running - 122 * bass, spread * .45, gel, flash * (.95 - .34 * climax));
    lens(c, x, floor, unit * .0065, colors[gel], flash);
    if (!cue.duet && climax > 0) {
      shaft(mid + span * u * .09, floor, mid + span * u * .92, -40, spread * .34, j % 2 ? 2 : 0,
        climax * (.31 + .30 * running + .17 * strike));
    }
    // Dotted arches of light rise from the lagoon. Their reflections share
    // the same fixed ripple positions as the overhead lamps.
    if (skin === 'echo' && j % 2 === 0) {
      const height = (94 + 365 * wide + 82 * bass) * (.53 + .47 * running);
      const intensity = power * (.32 + strike + .46 * other);
      const tint = house[(Math.abs(j) / 2) % 3];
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
    const lip = power * (.18 + strike * 1.25) * (.12 + .88 * running);
    lens(c, mid + span * u * .48, water ? floor + 3 : 872, unit * .0048, house[2], lip);
  }

  for (let b = -3; b <= 3; b++) {
    const center = fixture(s, b, 0);
    const x = mid + span * center.x;
    const tilt = center.tilt * Math.min(1, 1530 / span);
    const floating = skin === 'echo' || skin === 'nova' || skin === 'vesper';
    const gel = Math.abs(b) === 3 ? 0 : b === 0 ? 2 : 1;
    if (!floating) truss(c, x, center.y, span * .116, tilt, unit, colors[gel],
      center.strength * (.47 + strike + pulse * .24));
    for (let i = -2; i <= 2; i++) {
      const head = i === 0 ? center : fixture(s, b, i);
      const origin = mid + span * head.x;
      const top = head.y + (origin - x) * tilt + (floating ? 18 * Math.sin(phase / 8 + i * .72 + b) : 0);
      const end = mid + span * mix(head.aim, head.x * 1.25, bloom);
      const channel = i === 0 ? gel : (Math.abs(b) + Math.abs(i)) % 2 ? gel : Math.max(0, gel - 1);
      const tint = colors[channel];
      if (!floating) {
        const angle = Math.atan2(end - origin, waterline - top);
        c.fillStyle = '#040510';
        c.beginPath();
        c.ellipse(origin - unit * .009 * Math.sin(angle), top - unit * .009, unit * .009,
          unit * .016, -angle, 0, tau);
        c.fill();
      }
      const level = head.strength * (1 - .62 * climax) * (cue.duet && Math.abs(b) <= 1 ? .63 : 1);
      shaft(origin, top, end, waterline, spread * head.width * (1 - .29 * climax), channel, level);
      landing(end, tint, level * (.76 - .32 * climax), spread * head.width);
      lens(c, origin, top, unit * .0075, tint, level * 1.36);
      if (i === 0) pool(c, origin, top, span * .118, 158, tint, level * .28);
    }
  }
  // Fix the haze texture in space. Only the light passing through it changes.
  stageHaze(c, w, floor, 0);
}
