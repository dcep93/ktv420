import { seed } from '../stemScene';
import { tau, type Cue, type Levels } from './score';

type Context = CanvasRenderingContext2D;
const blue = '#006bb6', orange = '#f58426', navy = '#04112b', white = '#fff8ea';

function oval(ctx: Context, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
}

function hoop(ctx: Context, x: number, y: number, scale: number, side: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * side, scale);
  // Padded stanchion, smoked glass, shooter's square and the reflection off the glass.
  ctx.fillStyle = navy;
  ctx.fillRect(36, -62, 35, 331);
  ctx.fillRect(-6, -63, 67, 22);
  ctx.fillStyle = blue;
  ctx.fillRect(12, 105, 87, 158);
  ctx.fillStyle = '#064480';
  ctx.fillRect(83, 105, 16, 158);
  ctx.fillStyle = orange;
  ctx.fillRect(12, 112, 87, 8);
  oval(ctx, 47, 170, 26, 26);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = navy;
  ctx.beginPath();
  ctx.moveTo(47, 144); ctx.lineTo(47, 196);
  ctx.moveTo(21, 170); ctx.lineTo(73, 170);
  ctx.moveTo(34, 148); ctx.quadraticCurveTo(17, 170, 34, 192);
  ctx.moveTo(60, 148); ctx.quadraticCurveTo(77, 170, 60, 192);
  ctx.stroke();
  ctx.fillStyle = '#153055dd';
  ctx.fillRect(-114, -126, 228, 131);
  ctx.lineWidth = 14;
  ctx.strokeStyle = navy;
  ctx.strokeRect(-114, -126, 228, 131);
  ctx.strokeStyle = white;
  ctx.lineWidth = 5;
  ctx.strokeRect(-114, -126, 228, 131);
  ctx.strokeRect(-43, -76, 86, 63);
  ctx.beginPath();
  ctx.moveTo(-46, -123); ctx.lineTo(5, -123); ctx.lineTo(-70, 1); ctx.lineTo(-111, 1);
  ctx.fillStyle = '#b4eaff22';
  ctx.fill();
  ctx.beginPath();
  for (let i = -4; i <= 4; i++) {
    ctx.moveTo(i * 10, 0);
    ctx.lineTo(i * 7 + 12, 29);
    ctx.lineTo(i * 5, 58);
    ctx.lineTo(i * 7 - 12, 29);
    ctx.closePath();
  }
  ctx.lineWidth = 2.5;
  ctx.stroke();
  oval(ctx, 0, 0, 53, 7);
  ctx.strokeStyle = '#fa4a10';
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.fillStyle = '#ffab48';
  ctx.fillRect(-53, 4, 106, 4);
  ctx.restore();
}

function court(ctx: Context, w: number, floor: number, x: number, bass: number) {
  const wood = ctx.createLinearGradient(0, floor, 0, 1000);
  wood.addColorStop(0, '#b35427'); wood.addColorStop(.35, '#f3ac58'); wood.addColorStop(1, '#b75828');
  ctx.fillStyle = wood;
  ctx.fillRect(0, floor, w, 1000 - floor);
  // The seams open out as the boards approach the camera.
  const step = Math.max(32, w / 90);
  for (let i = -48; i < 48; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * step, floor);
    ctx.lineTo(x + (i + 1) * step, floor);
    ctx.lineTo(x + (i + 1) * step * 2, 1000);
    ctx.lineTo(x + i * step * 2, 1000);
    ctx.fillStyle = i % 2 ? '#ffdd88' : '#833626';
    ctx.globalAlpha = .24 * seed(i);
    ctx.fill();
    ctx.globalAlpha = .14;
    ctx.strokeStyle = navy;
    ctx.lineWidth = 1.7;
    ctx.stroke();
    const joint = seed(i * 5 + 21);
    ctx.fillStyle = '#521723';
    ctx.fillRect(x + i * step * (1 + joint), floor + joint * (1000 - floor), step * (1 + joint), 2);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = blue;
  ctx.fillRect(0, floor, w, 15);
  ctx.lineWidth = 5;
  ctx.strokeStyle = white;
  ctx.beginPath();
  ctx.moveTo(x, floor); ctx.lineTo(x, 1000);
  ctx.stroke();
  for (const side of [-1, 1]) {
    oval(ctx, x + side * 1170, 839, 655, 180);
    ctx.stroke();
  }
  oval(ctx, x, 843, 345, 91);
  ctx.fillStyle = '#08316b';
  ctx.fill(); ctx.stroke();
  oval(ctx, x, 843, 321, 82);
  ctx.strokeStyle = orange; ctx.lineWidth = 8;
  ctx.stroke();
  oval(ctx, x, 843, 297, 74);
  ctx.fillStyle = blue;
  ctx.fill();
  oval(ctx, x, 843, 351 + 95 * bass, 94 + 25 * bass);
  ctx.globalAlpha = .6 * bass;
  ctx.strokeStyle = white;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function arena(ctx: Context, w: number, cue: Cue, levels: Levels, floor: number, pan: number) {
  ctx.save();
  const { time, figure: { set, light } } = cue;
  const bright = set === 'bloom' || set === 'fan', night = set === 'storm' || set === 'eclipse';
  const warm = light === 'ember' || light === 'gold' || light === 'lacquer';
  const x = w / 2 + Math.min(w / 2300, 1) * pan * .28;
  const span = Math.min(w * .34, 1390), scale = Math.min(1, w / 1110);
  const ceiling = ctx.createLinearGradient(0, 0, 0, floor);
  ceiling.addColorStop(0, navy); ceiling.addColorStop(.41, night ? '#042048' : '#07498e');
  ceiling.addColorStop(1, '#020923');
  ctx.fillStyle = ceiling;
  ctx.fillRect(0, 0, w, 1000);

  // Three curving decks. Bound the number of lights on extra-wide canvases.
  const rise = (u: number) => 112 * Math.min(1, ((u - x) / Math.max(w * .55, 700)) ** 2);
  for (let tier = 0; tier < 3; tier++) {
    const y = floor - 465 + tier * 159;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const u = i * w / 24;
      ctx.lineTo(u, y - rise(u));
    }
    ctx.strokeStyle = navy; ctx.lineWidth = 55;
    ctx.stroke();
    ctx.strokeStyle = tier === 1 ? blue : '#10458d'; ctx.lineWidth = 32;
    ctx.stroke();
    ctx.strokeStyle = tier === 1 ? white : orange; ctx.lineWidth = 6;
    ctx.stroke();
    for (let i = 0; i < 390; i++) {
      const n = tier * 390 + i, u = w * seed(n) + (x - w / 2) * .4;
      const row = (i % 7) * 16;
      const spark = Math.max(0, Math.sin(n + time * 3)) ** 12;
      ctx.globalAlpha = .15 + .43 * seed(n + 18) + spark * (.15 + levels.other * .26);
      ctx.fillStyle = i % 6 === 0 ? orange : i % 3 === 0 ? white : '#339aff';
      ctx.fillRect(u, y - rise(u) + 33 + row - 8 * spark, 6 + 4 * tier, 5 + 5 * spark);
    }
    ctx.globalAlpha = 1;
  }

  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const start = x + side * (span + (i - 1) * 97 * scale);
      const end = x + side * span * (.52 + .42 * Math.sin(time * .86 + i * .49));
      const halo = ctx.createRadialGradient(start, 32, 5, start, 32, 119);
      halo.addColorStop(0, warm ? '#ffdfa0b3' : '#b5f7ffb3'); halo.addColorStop(1, '#ffffff00');
      ctx.fillStyle = halo;
      ctx.globalAlpha = .4 + levels.drums * .55;
      ctx.fillRect(start - 119, 0, 238, 151);
      const beam = ctx.createLinearGradient(0, 0, 0, floor);
      beam.addColorStop(0, warm ? '#ffb34e' : '#abfaff');
      beam.addColorStop(1, '#408cff00');
      ctx.beginPath();
      ctx.moveTo(start - 9, 32); ctx.lineTo(start + 9, 32);
      ctx.lineTo(end + 187, floor); ctx.lineTo(end - 187, floor);
      ctx.fillStyle = beam;
      ctx.globalAlpha = (bright ? .56 : .3) + levels.vocals * .26;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = white;
      for (let j = -2; j <= 2; j++) ctx.fillRect(start + j * 14 - 5, 23, 10, 10 + levels.drums * 11);
    }
    hoop(ctx, x + side * span, floor - 250 * scale, scale, side);
  }

  // A hanging scoreboard sits above the lead's head.
  ctx.save();
  ctx.translate(x, 0);
  const board = Math.min(w / 951, 1);
  ctx.scale(board, board);
  ctx.fillStyle = navy; ctx.fillRect(-353, -3, 706, 114);
  ctx.fillStyle = orange; ctx.fillRect(-349, 99, 698, 5 + levels.drums * 7);
  ctx.fillStyle = blue; ctx.fillRect(-344, 0, 688, 94);
  ctx.fillStyle = white;
  ctx.font = '900 69px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('NEW YORK', 0, 72, 410);
  ctx.fillStyle = navy;
  for (const side of [-1, 1]) ctx.fillRect(side * 278 - 59, 0, 118, 94);
  ctx.fillStyle = orange;
  ctx.fillText('20', -278, 72); ctx.fillText('26', 278, 72);
  ctx.restore();

  court(ctx, w, floor, x, levels.bass);
  const glare = ctx.createLinearGradient(0, floor, 0, 1000);
  glare.addColorStop(0, '#ffefa100'); glare.addColorStop(1, '#fff7d6');
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * (span - 66), floor);
    ctx.lineTo(x + side * (span + 66), floor);
    ctx.lineTo(x + side * (span + 239), 1000);
    ctx.lineTo(x + side * (span - 178), 1000);
    ctx.fillStyle = glare;
    ctx.globalAlpha = .14 + levels.drums * .18;
    ctx.fill();
  }
  ctx.restore();
}
