import { type ArtFrame } from './artSceneState';
import { glow } from './cinema/foreground';
import { musicalPulse } from './musicalMotion';
import { theatre } from './theatre';

export function drawRockShow({ c, w, h, state }: ArtFrame) {
  const { music, time: t } = state;
  const { drums, bass, vocals, other } = music.levels;
  if (Math.max(drums, bass, vocals, other) < 0.001) return;
  const hit = musicalPulse(music, 'drums', 10);
  const unit = Math.min(w, h);
  const floor = h * 0.864;
  c.fillStyle = '#080616';
  c.fillRect(0, 0, w, h);
  const haze = c.createLinearGradient(0, 0, 0, floor);
  haze.addColorStop(0, '#040309');
  haze.addColorStop(0.62, '#130d29');
  haze.addColorStop(1, '#382141');
  c.fillStyle = haze;
  c.fillRect(0, 0, w, floor);
  c.fillStyle = '#18101c';
  c.fillRect(0, floor, w, h * 0.061);
  c.fillStyle = '#6e3743';
  c.fillRect(0, h * 0.924, w, h * 0.003);
  const color = ['#56ccff', '#f375ce', '#8861ff', '#ffb544', '#3ef1cd', '#fc6773'];
  function beam(x: number, y: number, endX: number, endY: number, spread: number, tint: string, power: number) {
    if (power < 0.003) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = Math.min(0.95, power);
    const fill = c.createLinearGradient(x, y, endX, endY);
    fill.addColorStop(0, tint + 'f2');
    fill.addColorStop(0.38, tint + '72');
    fill.addColorStop(1, tint + '09');
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(x - unit * 0.003, y);
    c.lineTo(x + unit * 0.003, y);
    c.lineTo(endX + spread, endY);
    c.lineTo(endX - spread, endY);
    c.fill();
    c.restore();
    glow(c, x, y, unit * (0.024 + 0.049 * power), tint, power * 0.94);
    c.fillStyle = 'rgba(255,251,229,' + Math.min(1, power * 1.6) + ')';
    c.beginPath();
    c.arc(x, y, unit * 0.005, 0, Math.PI * 2);
    c.fill();
  }
  // Light banks lift and rotate together around a central pivot.
  for (let bank = 0; bank < 5; bank++) {
    const center = (bank - 2) * 0.123;
    const x = w * (0.5 + center),
      y = h * (0.22 + 0.069 * Math.cos(t * 0.27 + bank * 0.84));
    const tilt = 0.24 * Math.sin(0.39 * t + bank);
    c.strokeStyle = '#302c48';
    c.lineWidth = unit * 0.004;
    c.beginPath();
    c.moveTo(x - w * 0.055, y - tilt * w * 0.055);
    c.lineTo(x + w * 0.055, y + tilt * w * 0.055);
    c.stroke();
    for (let i = -3; i <= 3; i++) {
      const origin = x + w * i * 0.016,
        top = y + i * w * 0.016 * tilt;
      const offset = i * 0.036 * (1 + 0.8 * other) + 0.11 * Math.sin(0.58 * t + bank * 0.92);
      const level = bank % 2 ? other : vocals;
      const end = w * (0.5 + offset + center * Math.sin(t * 0.37));
      const tint = bank % 2 ? color[2] : color[1];
      beam(origin, top, end, floor, unit * (0.016 + 0.047 * level), tint, level * 0.81);
      if (i % 2 === 0) glow(c, end, floor, unit * 0.092, tint, level * 0.38);
    }
  }
  for (const side of [-1, 1]) {
    const origin = w * (0.5 + 0.261 * side);
    for (let i = 0; i < 11; i++) {
      const reach = 0.13 + 0.077 * i + 0.086 * Math.sin(t * 0.54 + i * 0.21);
      beam(
        origin,
        floor,
        w * (0.5 + side * (0.32 - reach * 0.63)),
        h * 0.11,
        unit * 0.029,
        color[i % 2 ? 4 : 0],
        Math.sqrt(bass) * 0.69,
      );
    }
    for (let i = 0; i < 9; i++) {
      const x = w * (0.5 + side * (0.018 + i * 0.032));
      const dx = side * w * (0.064 + 0.033 * Math.sin(t * 0.87 + i * 0.69));
      beam(x, h * 0.405, x + dx, floor, unit * (0.009 + hit * 0.028), color[3], 0.38 * drums + hit * 0.8);
      c.fillStyle = 'rgba(255,192,116,' + (0.08 + drums * 0.38 + hit * 0.44) + ')';
      c.fillRect(x - unit * 0.007, h * 0.4, unit * 0.014, unit * 0.009);
    }
  }
  c.save();
  c.globalAlpha = 0.71;
  theatre(c, w, h);
  c.restore();
  for (const side of [-1, 1]) {
    const x = w * 0.5 + side * (w * 0.5 - Math.min(0.067 * w, 0.143 * h));
    glow(c, x, h * 0.56, unit * 0.26, side < 0 ? '#df2347' : '#6420ee', 0.17 + 0.46 * other);
    glow(c, x, h * 0.22, unit * 0.17, '#ff8239', 0.13 + hit * 0.36);
  }
}
