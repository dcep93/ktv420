import { type ArtFrame } from './artSceneState';
import { glow } from './cinema/foreground';
import { musicalPulse, type MusicalMotion } from './musicalMotion';
import { beam, pool, stageHaze } from './stageLight';
import { theatre } from './theatre';

const rose = '#ff529d',
  pink = '#ff8fe0',
  blue = '#00aaff',
  violet = '#8334ff',
  ice = '#24ffbf',
  amber = '#ff9225';

// Each attack starts at center stage. Keep the previous wave alive when
// a second hit lands before the first one has reached the wings.
export function drumChase(music: MusicalMotion, distance: number) {
  const hits = music.gestures.drums;
  let peak = 0;
  for (let i = hits.count - 1; i >= 0; i--) {
    const age = music.time - hits.times[i] - 0.19 * distance;
    if (age < 0) continue;
    if (age > 0.6) break;
    peak = Math.max(peak, hits.strengths[i] * (1 - Math.exp(-age * 110)) * Math.exp(-age * 14));
  }
  return Math.min(1, peak * 1.6);
}

export function drawRockShow({ c, w, h, state }: ArtFrame) {
  const { music, time: t } = state;
  const { drums, bass, other } = music.levels;
  const voice = music.vocalLight;
  const hit = musicalPulse(music, 'drums', 10);
  const low = musicalPulse(music, 'bass', 6);
  const unit = Math.min(w / 1.54, h);
  const floor = h * 0.846;
  const span = Math.max(w * 0.56, w - h * 0.76);
  const mid = w / 2;

  c.fillStyle = '#06040c';
  c.fillRect(0, 0, w, h);
  const haze = c.createLinearGradient(0, 0, 0, floor);
  haze.addColorStop(0, '#010106');
  haze.addColorStop(0.58, '#09061a');
  haze.addColorStop(1, '#21102d');
  c.fillStyle = haze;
  c.fillRect(0, 0, w, floor);
  pool(c, mid, floor, span * 0.59, h * 0.43, rose, voice * 0.21);
  for (const side of [-1, 1]) {
    pool(c, mid + side * span * 0.34, floor * 0.9, span * 0.34, h * 0.51, blue, bass * 0.32);
    pool(c, mid + side * span * 0.21, h * 0.36, span * 0.36, h * 0.29, violet, other * 0.32);
  }

  // Deck, apron and a narrow lip of brass. Lighting that reaches the
  // deck spreads across the boards and reflects toward the audience.
  const deck = c.createLinearGradient(0, floor, 0, h * 0.94);
  deck.addColorStop(0, '#231628');
  deck.addColorStop(0.54, '#110e20');
  deck.addColorStop(1, '#080610');
  c.fillStyle = deck;
  c.fillRect(0, floor, w, h * 0.095);
  c.fillStyle = '#512833';
  c.fillRect(0, h * 0.94, w, h * 0.003);

  function landing(x: number, width: number, tint: string, power: number) {
    pool(c, x, floor, width * 1.25, h * 0.018, tint, power * 0.65);
    pool(c, x, floor, width * 0.37, h * 0.105, tint, power * 0.38);
  }
  function lens(x: number, y: number, tint: string, power: number) {
    if (power < 0.003) return;
    glow(c, x, y, unit * 0.055, tint, power * 0.7);
    pool(c, x, y, unit * 0.037, unit * 0.014, tint, power * 1.15);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.fillStyle = 'rgba(255,251,232,' + Math.min(1, power * 2.5) + ')';
    c.beginPath();
    c.arc(x, y, unit * 0.005, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // Bass attacks push a brighter stripe through the long, slow fans.
  const fan = 0.5 + 0.5 * Math.sin(0.32 * t);
  const width = Math.min(span * 0.082, unit * 0.076);
  for (const side of [-1, 1]) {
    const origin = mid + span * 0.43 * side;
    for (let i = 0; i < 11; i++) {
      const u = i / 10;
      const x = origin - side * span * 0.044 * u;
      const end = mid + span * side * (0.46 - 0.09 * Math.cos(t * 0.38) - u * (0.46 + 0.49 * fan));
      const tint = i % 3 === 0 || i === 10 ? ice : blue;
      const ripple = 0.5 + 0.5 * Math.cos(i * 1.31 - t * 0.63 - low * 0.58);
      const power = (0.78 * bass + 0.46 * low) * (0.22 + 0.78 * ripple);
      beam(c, x, floor, end, h * 0.07, width * (0.62 + 0.22 * fan), tint, power);
    }
    for (let j = 0; j < 4; j++) lens(origin - (side * span * 0.044 * j) / 3, floor, ice, 0.47 * bass + 0.45 * low);
    pool(c, origin - side * span * 0.022, floor, span * 0.112, h * 0.14, blue, 0.51 * bass + 0.29 * low);
    landing(origin - side * span * 0.022, span * 0.075, ice, 0.64 * bass + 0.45 * low);
  }

  // Five slow trusses. The center follows the voice, the flanking pairs
  // open like wings, then fold through one another in mirror image.
  const cross = 0.5 + 0.5 * Math.sin(t * 0.157);
  const sweep = Math.sin(t * 0.213);
  const focus = 0.5 + 0.5 * Math.cos(t * 0.37);
  for (let bank = -2; bank <= 2; bank++) {
    const inner = Math.abs(bank) === 1;
    const x = mid + span * bank * 0.159;
    const y = h * (0.286 + 0.035 * Math.cos(t * 0.024 + Math.abs(bank) * 1.47));
    const tilt = 0.103 * Math.min(1, (2 * h) / w) * Math.sin(0.033 * t + Math.abs(bank)) * Math.sign(bank);
    c.strokeStyle = '#171427';
    c.lineWidth = unit * 0.0024;
    c.beginPath();
    for (const side of [-1, 1]) {
      const dx = side * span * 0.061;
      c.moveTo(x + dx, 0);
      c.lineTo(x + dx, y + tilt * dx - unit * 0.019);
    }
    c.stroke();
    c.lineWidth = unit * 0.005;
    c.strokeStyle = '#262035';
    c.beginPath();
    c.moveTo(x - span * 0.072, y - tilt * span * 0.072 - unit * 0.019);
    c.lineTo(x + span * 0.072, y + tilt * span * 0.072 - unit * 0.019);
    c.stroke();
    const aim = inner ? bank * (0.37 - 0.62 * cross) : bank * (0.188 * cross - 0.091);
    const spread = inner ? 0.04 + 0.033 * sweep : 0.058 - 0.027 * sweep;
    const pan = aim + 0.079 * Math.sin(t * 0.26 + Math.abs(bank) * 2);
    // Hand the lead between the center and wings during sustained notes.
    const lead = inner ? other * 0.91 : voice * (0.54 + 0.46 * (bank === 0 ? focus : 1 - focus));
    for (let i = -3; i <= 3; i++) {
      const dx = i * span * 0.021;
      const origin = x + dx,
        top = y + dx * tilt;
      const end = mid + span * (pan + spread * i);
      const tint = inner ? (i % 2 ? '#946eff' : violet) : i % 3 ? rose : pink;
      const level = inner ? other : voice;
      const wave = 0.5 + 0.5 * Math.cos(t * 0.73 + Math.abs(bank * 7 + i) * 1.22);
      const power = lead * (0.17 + 1.07 * wave);
      c.fillStyle = '#090812';
      c.beginPath();
      const angle = Math.atan2(end - origin, floor - top) * 0.5;
      c.ellipse(
        origin - unit * 0.01 * Math.sin(angle),
        top - 0.01 * unit,
        unit * 0.0078,
        unit * 0.013,
        -angle,
        0,
        2 * Math.PI,
      );
      c.fill();
      beam(c, origin, top, end, floor, width * (0.52 + 0.41 * level), tint, power);
      lens(origin, top, tint, power);
      landing(end, width, tint, power * 0.58);
    }
  }
  // Amber battens run a chase out to the wings, mirrored in the footlights.
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    const chase = drumChase(music, u);
    const power = 0.165 * drums + 0.07 * hit + 0.95 * chase;
    for (const side of [-1, 1]) {
      const x = mid + span * side * (0.026 + u * 0.388);
      const y = h * (0.375 + 0.061 * u * u);
      const end = x + side * span * (0.105 * Math.sin(t * 0.42 + u * 2.3) - 0.046);
      beam(c, x, y, end, floor, width * (0.49 + 0.31 * chase), amber, power);
      lens(x, y, amber, power);
      landing(end, width * 0.76, amber, power * 0.73);
      lens(x, h * 0.92, amber, 0.075 * drums + 0.65 * chase);
    }
  }
  stageHaze(c, w, floor, t);
  theatre(c, w, h);
  const wings = c.createLinearGradient(0, 0, w, 0);
  const dim = 'rgba(4,2,14,' + (0.46 - 0.11 * other - 0.06 * voice) + ')';
  const edge = (w - span) / w;
  wings.addColorStop(0, dim);
  wings.addColorStop(0.37 * edge, dim);
  wings.addColorStop(0.72 * edge, '#04020e00');
  wings.addColorStop(1 - 0.72 * edge, '#04020e00');
  wings.addColorStop(1 - 0.37 * edge, dim);
  wings.addColorStop(1, dim);
  c.fillStyle = wings;
  c.fillRect(0, 0, w, h);
  for (const side of [-1, 1]) {
    const x = mid + side * (mid - Math.min(0.104 * w, 0.205 * h));
    glow(c, x - side * unit * 0.16, h * 0.73, unit * 0.38, blue, 0.3 * bass + 0.15 * low);
    glow(c, mid + span * 0.28 * side, h * 0.12, unit * 0.32, rose, 0.31 * voice);
    glow(c, x, h * 0.56, unit * 0.26, side < 0 ? rose : violet, 0.08 + 0.44 * other);
    glow(c, x, h * 0.22, unit * 0.17, amber, 0.13 + hit * 0.46);
  }
}
