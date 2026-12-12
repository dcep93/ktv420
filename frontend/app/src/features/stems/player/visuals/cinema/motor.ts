import { musicalHistory } from '../musicalMotion';
import { glow, type Frame } from './foreground';
const paths = new Map<string, Path2D>();
function coupe({ c, w, h, t, m, kick }: Frame, party: boolean) {
  const size = Math.min(h * 0.00138, w * 0.00178);
  const bass = m.levels.bass,
    beat = kick,
    shine = 0.5 + 0.5 * Math.cos(t * 5.32);
  c.save();
  c.translate(w * 0.5, h * 0.748);
  c.scale(size, size);
  function paint(d: string, fill: string | CanvasGradient) {
    let path = paths.get(d);
    if (!path) {
      path = new Path2D(d);
      paths.set(d, path);
    }
    c.fillStyle = fill;
    c.fill(path);
  }
  function metal(top: number, bottom: number, ...stops: string[]) {
    const g = c.createLinearGradient(0, top, 0, bottom);
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
    return g;
  }
  c.fillStyle = '#040616c7';
  c.beginPath();
  c.ellipse(0, 36, 114, 16, 0, 0, Math.PI * 2);
  c.fill();
  c.save();
  c.scale(1, 0.22);
  glow(c, 0, 185, 148, '#00bcff', bass * (party ? 1.7 : 0.65));
  c.restore();
  const body = metal(-64, 36, '#efa9a2', '#553f80', party ? '#b444ac' : '#9283af', '#201e42', '#131027');
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    paint('M72 10H106L104 42Q103 47 98 47H79Q75 47 73 40Z', '#070813');
    paint('M77 -27L104 -33Q116 -30 107 -23L85 -21Z', body);
    paint('M-1 -62Q42 -63 55 -57L86 -32Q101 -30 108 -14L109 13L101 35L71 39L50 33H-1Z', body);
    paint('M0 -60L48 -58L65 -38L59 -25L0 -24Z', metal(-63, -24, '#846b9f', '#191834', '#0a1028'));
    paint('M45 -59Q59 -57 78 -29L91 -17L75 -20L50 -40Z', metal(-58, -19, '#d48689', '#4f447e', '#aea3d0'));
    paint('M-1 -43H40L55 -16H-1Z', '#16152e');
    c.fillStyle = '#575274';
    for (let i = 0; i < 5; i++) c.fillRect(2, -40 + i * 5, 38 + i * 2, 1.15);
    paint('M0 -14L107 -16L104 7L72 20L0 13Z', '#0c0c20');
    paint('M0 20L51 21L80 26L106 17L100 35L0 40Z', '#10101e');
    paint('M0 29L66 29L90 36L70 43H0Z', '#050717');
    paint('M0 -17L94 -20L108 -16L69 -13L0 -14Z', '#c1afd3');
    paint('M26 -9L102 -12L95 -6L32 -3Z', '#ff2945');
    paint('M28 -9L101 -12L97 -10L31 -7Z', '#ffdbc4');
    c.fillStyle = '#ff644a';
    for (let j = 0; j < 9; j++) c.fillRect(37 + j * 6, -4 - j * 0.25, 3.4, 3);
    glow(c, 68, -7, 49, '#ff112e', 0.26 + beat * 0.58);
    c.fillStyle = '#45405a';
    for (let j = 0; j < 7; j++) c.fillRect(21 + j * 7, 6, 3, 5);
    for (let j = 0; j < 4; j++) c.fillRect(19 + j * 13, 30, 1.3, 11);
    c.strokeStyle = '#8d859f';
    c.lineWidth = 1.4;
    c.beginPath();
    c.ellipse(84, 28, 10, 4, 0, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = 'rgba(255,226,203,' + (0.17 + 0.53 * shine) + ')';
    c.beginPath();
    c.moveTo(41, -60);
    c.quadraticCurveTo(54, -62, 88, -25);
    c.stroke();
    glow(c, 79, -29, 22, party ? '#ce3bff' : '#ff9071', shine * 0.31 + m.levels.other * 0.4);
    c.restore();
  }
  paint('M-15 14H15V26H-15Z', '#a692b7');
  c.font = 'bold 8px monospace';
  c.fillStyle = '#251828';
  c.textAlign = 'center';
  c.fillText('KTV420', 0, 23);
  c.restore();
}
export function motor(frame: Frame, desert: boolean, party: boolean) {
  const { w, h, t, c, m } = frame,
    horizon = h * (desert ? 0.49 : 0.44),
    travel = t * (desert || party ? 32 : 21);
  const { drums, bass, other, vocals } = m.levels;
  const kick = frame.kick;
  const lift = 0.083 * Math.sin(t * 0.38) + 0.059 * Math.sin(t * 0.19);
  const center = (z: number) => w * 0.5 + h * lift * (1 - Math.exp(-Math.max(0, z - 5) / 63));
  // The gantry ends at its two posts. Fade it in along the horizon.
  const distance = (162 - (travel % 420) + 420) % 420;
  if (!desert && distance > 2 && distance < 240 && (travel + distance) % 1680 < 1370) {
    const scale = h / distance,
      y = horizon - 4.55 * scale;
    c.save();
    c.globalAlpha = Math.min(1, (240 - distance) / 94);
    const steel = c.createLinearGradient(0, y - 1.5 * scale, 0, y);
    steel.addColorStop(0, '#584057');
    steel.addColorStop(0.31, '#302439');
    steel.addColorStop(1, '#161327');
    c.fillStyle = steel;
    c.fillRect(center(distance) - 8.58 * scale, y - 1.5 * scale, 17.16 * scale, 1.5 * scale);
    c.fillStyle = party ? '#f354df' : '#cd8268';
    c.fillRect(center(distance) - 8.58 * scale, y - 1.24 * scale, 17.16 * scale, 0.064 * scale);
    for (const side of [-1, 1]) {
      const x = center(distance) + side * 8.1 * scale;
      c.fillStyle = '#241c36';
      c.fillRect(x - scale * 0.48, y, scale * 0.96, scale * 6.71);
      glow(c, x, y, 1.5 * scale, '#ff8b56', 0.36 + kick * 0.6);
    }
    const exits = ['Ocean Drive', 'Marina', 'Airport', 'Port', 'Old Town', 'South Beach'];
    const exit = Math.round((travel + distance - 162) / 420);
    c.translate(center(distance), y);
    c.scale(scale / 100, scale / 100);
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * 335, -86);
      c.fillStyle = '#095451';
      c.fillRect(-300, -86, 600, 172);
      c.strokeStyle = '#b8e3ca';
      c.lineWidth = 5.5;
      c.strokeRect(-294, -80, 588, 160);
      c.textAlign = 'center';
      c.fillStyle = '#fbffe0';
      c.font = '600 66px sans-serif';
      c.fillText(exits[(exit + (side === 1 ? 1 : 0)) % exits.length], 0, -6, 545);
      c.scale(100, 100);
      c.translate(0, 0.35);
      if (side === 1) c.rotate(-2.36);
      c.beginPath();
      c.moveTo(0, -0.24);
      c.lineTo(0, 0.25);
      c.moveTo(-0.2, 0.05);
      c.lineTo(0, 0.25);
      c.lineTo(0.2, 0.05);
      c.lineWidth = 0.105;
      c.stroke();
      c.restore();
    }
    c.restore();
  }
  for (let i = 20; i >= 0; i--) {
    const z = 12 * (i + 1) - (travel % 12);
    if (z < 2) continue;
    const k = h / z,
      y = horizon + k * 2.16,
      mid = center(z);
    // Poles stop at the tunnel entrance. The exit emerges in the distance.
    if (!desert && (travel % 1680) + z >= 1380 && (travel % 1680) + z < 1680) continue;
    const id = Math.round((z + travel) / 12);
    if (!desert && !party && id % 2) continue;
    for (const side of [-1, 1]) {
      const x = mid + side * k * (desert ? 6.12 : 6.78);
      if (x < -3 * k || x > w + 3 * k) continue;
      const chase = !party && !desert ? kick * 0.82 : kick * (0.57 + 0.43 * Math.cos(id * 1.7 - 12 * t));
      const top = y - (desert ? 1 : 6.35) * k;
      const cx = x - side * k * (desert ? 0 : 1.2);
      if (desert && id % 3 === 1) {
        c.strokeStyle = '#140f25';
        c.lineWidth = k * 0.22;
        c.lineCap = 'round';
        const base = x + side * k * 2.7;
        c.beginPath();
        c.moveTo(base, y);
        c.lineTo(base, y - 3 * k);
        c.moveTo(base, y - k);
        c.quadraticCurveTo(base + 0.65 * k, y - k, base + 0.65 * k, y - 1.6 * k);
        c.lineTo(base + 0.65 * k, y - 2.4 * k);
        c.moveTo(base, y - 1.6 * k);
        c.quadraticCurveTo(base - 0.54 * k, y - 1.6 * k, base - 0.54 * k, y - 2.3 * k);
        c.stroke();
      }
      c.beginPath();
      c.strokeStyle = '#29243f';
      c.lineWidth = Math.max(0.8, k * 0.075);
      c.moveTo(x, y);
      c.lineTo(x, top + k * 0.41);
      c.quadraticCurveTo(x, top, cx, top);
      c.stroke();
      glow(c, cx, top, Math.max(2, k * (0.8 + chase * 1.5)), party ? '#ff4582' : '#ff9a49', 0.26 + 0.4 * drums + chase);
      c.fillStyle = 'rgba(255,242,188,' + Math.min(1, 0.4 + drums + 0.84 * chase) + ')';
      c.fillRect(cx - 0.14 * k, top, Math.max(1, k * 0.28), Math.max(1, k * 0.11));
      if (party && other > 0.001) {
        const amp = m.texture[id % 3],
          height = (0.4 + amp * 6 + other * 2.8) * k;
        if (id % 4 === 1 && z > 10 && z < 140) {
          // Moving heads along the deck. Each bank sweeps in a different band.
          c.save();
          c.translate(x, y - height);
          c.globalCompositeOperation = 'lighter';
          const color = side === 1 ? '#86eeff' : '#ef70ff';
          const beam = c.createLinearGradient(0, 0, 0, -k * 15);
          beam.addColorStop(0, color);
          beam.addColorStop(0.32, color + '68');
          beam.addColorStop(1, color + '00');
          c.fillStyle = beam;
          c.globalAlpha = Math.min(0.78, (other + amp) * (0.53 + kick));
          c.rotate(-side * (0.65 + 0.5 * Math.sin(t * 1.45 + id * 0.43)));
          for (let j = 0; j < 5; j++) {
            c.beginPath();
            c.moveTo(0, 0);
            c.lineTo(-k * 0.34, -k * 15);
            c.lineTo(k * 0.34, -k * 15);
            c.fill();
            c.rotate(side * 0.156);
          }
          c.restore();
        }
        c.fillStyle = 'rgba(159,63,255,' + other * 0.64 + ')';
        c.fillRect(x - 0.29 * k, y - height, 0.58 * k, height);
        c.fillStyle = 'rgba(255,204,88,' + other + ')';
        c.fillRect(x - 0.29 * k, y - height, 0.58 * k, 0.12 * k);
      }
    }
  }
  if (party && vocals > 0.001)
    for (const side of [-1, 1]) {
      c.beginPath();
      for (let j = 0; j <= 132; j++) {
        const p = j / 132,
          z = 1 / (0.006 + p * 0.21),
          a = musicalHistory(m, 'vocals', p * 2.7);
        const y = horizon + h * p * (0.24 - 0.46 * a + 0.108 * Math.sin(12 * p + t * 2) * vocals);
        c.lineTo(center(z) + side * h * (0.04 + p * 1.25), y);
      }
      for (const [width, alpha] of [
        [0.05, 0.19],
        [0.021, 0.54],
        [0.004, 1],
      ]) {
        c.lineWidth = Math.max(0.75, h * width);
        c.strokeStyle = 'rgba(255,83,182,' + alpha * vocals + ')';
        c.stroke();
      }
    }
  if (!desert) coupe(frame, party);
  if (party && bass > 0) glow(c, w * 0.5, h * 0.94, h * 0.24, '#00a9ff', bass * 0.21);
}
