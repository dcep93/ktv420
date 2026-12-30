import { seed } from '../stemScene';
import { mix, tau, type Cue, type Levels } from './score';

type Context = CanvasRenderingContext2D;
const { sin, cos, min, max } = Math;

function quad(ctx: Context, color: string, x: number, y: number, width: number, end: number, bottom: number, span: number) {
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + width, y);
  ctx.lineTo(end + span, bottom); ctx.lineTo(end, bottom);
  ctx.fillStyle = color; ctx.fill();
}

function horizon(ctx: Context, w: number, floor: number, edge: string, center: string, road: string) {
  const sky = ctx.createLinearGradient(0, 0, 0, 1000);
  sky.addColorStop(0, '#080820');
  sky.addColorStop(floor * .0006, edge);
  sky.addColorStop(floor / 1000, center);
  sky.addColorStop(floor / 1000, road);
  sky.addColorStop(1, '#05051b');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, 1000);
}

export function circuit(ctx: Context, w: number, cue: Cue, levels: Levels, floor: number, pan: number) {
  const { time, figure: { set, light } } = cue;
  const night = set === 'storm' || set === 'eclipse';
  const open = set === 'lake' || set === 'grove';
  const x = w / 2 + pan * min(.65, w / 1800);
  const neon = light === 'ice' || light === 'jade' ? '#95efff' : '#fff6ba';
  const size = min(1, w / 1200);
  ctx.save();
  horizon(ctx, w, floor, night ? '#241649' : '#8b183e', night ? '#ff3973' : '#ff9326', '#55324b');

  // A cropped, striped sun and sliding skyline behind the bridge.
  const r = min(212, w * .22) * (1 + .12 * levels.bass);
  ctx.save();
  ctx.beginPath(); ctx.arc(x, floor - 209, r, 0, tau); ctx.clip();
  ctx.fillStyle = night ? '#ff396d' : '#ffcd55';
  for (let i = 0; i < 18; i++) ctx.fillRect(x - r, floor - 209 - r + i * r / 9, r * 2, r / 9 * (1 - i * .041));
  ctx.restore();
  const step = max(43, w / 88);
  for (let i = -6; i < w / step + 6; i++) {
    const left = i * step + pan * .6, h = (open ? 102 : 266) * seed(i + 2) ** 2 + 30;
    ctx.fillStyle = '#1c1434'; ctx.fillRect(left, floor - h, step + 1, h);
    ctx.fillStyle = '#ff7262'; ctx.fillRect(left, floor - h, step - 2, 3);
    for (let j = 0; j < 4; j++) ctx.fillRect(left + step * .13, floor - h * (.85 - j * .13), step * .4, 3);
  }

  // Striped rumble strips and dash marks accelerate toward the camera.
  const depth = 1000 - floor;
  const far = 270 * size, near = max(950 * size, w * .64);
  quad(ctx,'#19162d',x - far,floor,2 * far,x - near,1000,2 * near);
  const phase = (time * (night ? 1.7 : 2.8)) % 2;
  for (const sign of [-1,1]) {
    for (let i = -2; i < 14; i++) {
      const a = (max(0, i + phase) / 14) ** 2, b = (max(0, i + 1 + phase) / 14) ** 2;
      const u = mix(far,near,a), v = mix(far,near,b);
      const top = floor + a * depth, base = floor + b * depth;
      quad(ctx,i % 2 ? '#ff2e35' : '#fff1cb',x + sign * u,top,sign * u * .14,x + sign * v,base,sign * v * .14);
      if (i % 2) quad(ctx, '#ffbd56', x + sign * u * .6,top,u * .026,x + sign * v * .6,base,v * .026);
    }
    // Angled guard rails and sweeping streaks of headlights.
    ctx.save();
    ctx.translate(x, floor); ctx.scale(sign, 1);
    const length = w * .67 + 200;
    quad(ctx,'#26102d',far,-91,length,far,0,length);
    for (let j = 0; j < 3; j++) {
      const y = -85 + j * 25;
      ctx.fillStyle = j === 1 ? neon : '#ff364a';
      ctx.fillRect(far, y, length, j === 1 ? 4 : 10);
      for (let i = 0; i < 8; i++) {
        const u = ((i + time * 2.1 + .52 * j) % 8) / 8;
        ctx.fillStyle = '#fff8da'; ctx.fillRect(far + u * length, y - 5, 12 + u * 130, 8 + levels.drums * 10);
      }
    }
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, 0); ctx.scale(size, 1);
  for (const side of [-1,1]) {
    ctx.fillStyle = '#1c122e'; ctx.fillRect(side * 535 - 39, 45, 78, floor - 45);
    ctx.fillStyle = '#ff413f'; ctx.fillRect(side * 535 - 34, 54, 9, floor - 54);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i <= 1 + levels.other * 6 ? neon : '#793155';
      ctx.fillRect(side * 535 - 14, floor - 120 - i * 57, 38, 34);
    }
  }
  ctx.fillStyle = '#171128'; ctx.fillRect(-610, 15, 1220, 117);
  ctx.fillStyle = '#ff393c'; ctx.fillRect(-610, 118, 1220, 8 + levels.drums * 9);
  ctx.fillStyle = '#fff7dc';
  for (let j = 0; j < 3; j++) for (let i = 0; i < 40; i++) {
    if ((i + j) % 2 && (i < 14 || i >= 26)) ctx.fillRect(i * 30 - 600, 22 + 30 * j, 30, 30);
  }
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.arc(i * 65, 68, 23 + 4 * levels.drums, 0, tau);
    ctx.fillStyle = i <= Math.round(2 * sin(time * 4)) ? neon : '#d82035'; ctx.fill();
  }
  ctx.restore(); ctx.restore();
}

export function grid(ctx: Context, w: number, cue: Cue, levels: Levels, floor: number, pan: number) {
  const { time, figure: { set, light } } = cue;
  const bright = set === 'fan' || set === 'bloom';
  const mint = '#40ffe3', lime = '#c7ff37', blue = '#169de8';
  const hue = light === 'indigo' || light === 'plum' ? '#351061' : '#073253';
  const x = w * .5 + pan * min(.48, w / 1600);
  ctx.save();
  horizon(ctx,w,floor,hue,'#09978f','#094255');
  ctx.strokeStyle = mint;
  ctx.lineWidth = 2;
  ctx.globalAlpha = .48 + levels.bass * .42;
  ctx.beginPath();
  for (let i = 0; i < 13; i++) {
    const y = floor + ((i + time * 1.7) % 13 / 13) ** 2 * (1000 - floor);
    ctx.moveTo(0,y); ctx.lineTo(w,y);
  }
  for (let i = -15; i <= 15; i++) {
    const dx = i * max(138, w / 22);
    ctx.moveTo(x + dx * .1, floor); ctx.lineTo(x + dx, 1000);
  }
  ctx.stroke();
  // Curves are driven by the four level envelopes. No sampled audio is stored.
  const step = max(28,w / 100);
  for (let i = 0; i < w / step; i++) {
    const s = sin(i * .21 + time * 2.38), edge = min(1, Math.abs(i * step - x) / min(580,w / 2));
    const n = Math.floor(1 + (3 + 11 * s ** 2 + 7 * levels.vocals + 6 * seed(i)) * edge);
    for (let j = 0; j < n; j++) {
      ctx.fillStyle = j === n - 1 ? lime : j < n / 2 ? blue : mint;
      ctx.globalAlpha = j === n - 1 ? .83 : .19 + .33 * levels.other;
      ctx.fillRect(i * step, floor - (j + 1) * 19, step * .79, 14);
    }
  }
  ctx.translate(x, 355);
  const scale = min(1, w / 840);
  ctx.scale(scale,scale);
  for (let ring = 0; ring < 5; ring++) {
    ctx.beginPath();
    for (let j = 0; j <= 156; j++) {
      const a = tau * j / 156;
      const wave = cos(a * (bright ? 12 : 6) + time * 2.4 + ring * .41);
      const r = 202 + 29 * ring + 42 * levels.bass + wave * (8 + levels.other * 47);
      const ratio = set === 'gallery' ? 1.8 : set === 'eclipse' ? .9 : 1.22;
      ctx.lineTo(ratio * r * cos(a), r * sin(a));
    }
    ctx.closePath();
    ctx.globalAlpha = ring === 0 ? .96 : .33 + .34 * levels.drums;
    ctx.strokeStyle = ring === 0 ? lime : mint;
    ctx.lineWidth = ring === 0 ? 6 : 2; ctx.stroke();
  }
  ctx.restore();
}
