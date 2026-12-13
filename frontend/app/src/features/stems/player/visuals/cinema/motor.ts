import { musicalHistory } from '../musicalMotion';
import { destination } from './destinations';
import { highwaySpeed, citySpeed, partyHeight, partyBend, type PartyRide } from './drive';
import { glow, type Frame } from './foreground';
const paths = new Map<string, Path2D>();
function coupe({ c, w, h, t, m, kick }: Frame, party: boolean, turn: number) {
  const size = Math.min(h * (party ? 0.00124 : 0.00138), w * 0.00178);
  const bass = m.levels.bass,
    beat = kick,
    shine = 0.5 + 0.5 * Math.cos(t * 5.32);
  c.save();
  // On the raceway the tail swings slightly outside the turn.
  c.translate(w * 0.5 + h * turn * (party ? -0.034 : 0.029), h * (party ? 0.772 : 0.748));
  c.rotate(turn * (party ? -0.054 : 0.045));
  c.transform(1, 0, -turn * 0.32, 1, 0, 0);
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
    c.scale(side * (1 - side * turn * 0.092), 1);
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
    if (party && bass > 0.01) {
      // Taper the exhaust into the slipstream behind the two outlets.
      const length = 32 + bass * 146;
      const jet = c.createLinearGradient(0, 28, 0, 28 + length);
      jet.addColorStop(0, '#fff7fd');
      jet.addColorStop(0.14, '#50dcffcd');
      jet.addColorStop(0.52, '#6744ff6e');
      jet.addColorStop(1, '#861bff00');
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.min(1, bass * 1.5);
      c.fillStyle = jet;
      c.beginPath();
      c.moveTo(75, 28);
      c.lineTo(93, 28);
      c.lineTo(84 + length * 0.43, 28 + length);
      c.closePath();
      c.fill();
      glow(c, 84, 31, 31, '#47bcff', bass);
      c.restore();
    }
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
export function motor(frame: Frame, desert: boolean, ride?: PartyRide) {
  const { w, h, t, c, m } = frame,
    horizon = h * (desert ? 0.49 : 0.44),
    travel = ride?.travel ?? t * (desert ? highwaySpeed : citySpeed);
  const party = !!ride;
  const eye = party ? partyHeight : 2.16;
  const { drums } = m.levels;
  const kick = frame.kick;
  const lift = ride?.turn ?? 0.083 * Math.sin(t * 0.38) + 0.059 * Math.sin(t * 0.19);
  const center = (z: number) =>
    w * 0.5 + h * (ride ? partyBend(ride, z) : lift * (1 - Math.exp(-Math.max(0, z - 5) / 63)));
  if (ride) {
    c.save();
    c.translate(w * 0.5, horizon);
    c.rotate(-ride.bank);
    c.translate(-w * 0.5, -horizon);
  }
  // Fade the gantry in along the horizon.
  const distance = (162 - (travel % 420) + 420) % 420;
  const range = party ? 306 : 240;
  const signVisible = !desert && distance > 2 && distance < range && (travel + distance) % 1680 < 1370;
  const poleScale = signVisible ? h / distance : 0;
  const signScale = poleScale * (party ? 2.5 : 1);
  const signY = horizon - (6.71 - eye) * poleScale;
  const signOpacity = Math.min(1, (range - distance) / 94);
  if (signVisible) {
    const scale = poleScale,
      y = signY;
    // Enlarge the signs at racing speed. Keep the bottom
    // edge and the supports fixed so the whole road stays visible underneath.
    const span = party ? 6.55 * signScale : 8.58 * scale;
    c.save();
    c.globalAlpha = signOpacity;
    const steel = c.createLinearGradient(0, y - 1.5 * signScale, 0, y);
    steel.addColorStop(0, '#584057');
    steel.addColorStop(0.31, '#302439');
    steel.addColorStop(1, '#161327');
    c.fillStyle = steel;
    c.fillRect(center(distance) - span, y - 1.5 * signScale, 2 * span, 1.5 * signScale);
    c.fillStyle = '#cd8268';
    c.fillRect(center(distance) - span, y - 1.24 * signScale, 2 * span, 0.064 * signScale);
    for (const side of [-1, 1]) {
      const x = center(distance) + side * 8.1 * scale;
      c.fillStyle = '#241c36';
      c.fillRect(x - scale * 0.48, y, scale * 0.96, scale * 6.71);
      glow(c, x, y, 1.5 * scale, '#ff8b56', 0.36 + kick * 0.6);
    }
    c.restore();
    if (!party) panels();
  }
  function panels() {
    c.save();
    c.globalAlpha = signOpacity;
    // Every fourth gantry lies inside a tunnel.
    const exit = Math.round((travel + distance - 162) / 420);
    c.translate(center(distance), signY);
    c.scale(signScale / 100, signScale / 100);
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
      c.font = '600 76px sans-serif';
      c.fillText(destination(exit - Math.floor(exit / 4), side), 0, -6, 545);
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
      y = horizon + k * eye,
      mid = center(z);
    // Poles stop at the tunnel entrance. The exit emerges in the distance.
    if (!desert && (travel + z) % 1680 >= 1380) continue;
    const id = Math.round((z + travel) / 12);
    if (!desert && !party && id % 2) continue;
    for (const side of [-1, 1]) {
      const x = mid + side * k * (desert ? 6.12 : 6.78);
      if (x < -3 * k || x > w + 3 * k) continue;
      const chase = !desert ? kick * 0.82 : kick * (0.57 + 0.43 * Math.cos(id * 1.7 - 12 * t));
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
      if (party && z < 64) {
        // Project the lamp's recent path into the edge of the frame.
        const behind = z + 4.9;
        const px = center(behind) + (side * h * 5.58) / behind,
          py = horizon - ((6.35 - eye) * h) / behind;
        const trail = c.createLinearGradient(px, py, cx, top);
        trail.addColorStop(0, '#5c3dff00');
        trail.addColorStop(1, side > 0 ? '#ff6486ba' : '#89dbffba');
        c.strokeStyle = trail;
        c.lineWidth = 0.066 * k;
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(cx, top);
        c.stroke();
      }
      glow(
        c,
        cx,
        top,
        Math.max(2, k * (0.8 + chase * 1.5)),
        party ? (side > 0 ? '#ff4285' : '#67d8ff') : '#ff9a49',
        0.19 + 0.38 * drums + chase,
      );
      c.fillStyle = 'rgba(255,242,188,' + Math.min(1, 0.4 + drums + 0.84 * chase) + ')';
      c.fillRect(cx - 0.14 * k, top, Math.max(1, k * 0.28), Math.max(1, k * 0.11));
    }
  }
  if (party) {
    const voice = m.levels.vocals;
    // Smooth about a third of a second of vocal history. Advance the
    // sampling window between 30 Hz ticks so peaks flow at display rate.
    const envelope = new Float32Array(49);
    const fraction = m.time - m.tick / 30;
    for (let i = 0; i < envelope.length && voice >= 0.001; i++) {
      for (let j = -5; j <= 5; j++) {
        envelope[i] += (musicalHistory(m, 'vocals', i * 0.05 + j / 30 - fraction) * (6 - Math.abs(j))) / 36;
      }
    }
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1]) {
      for (let i = 1; i <= 12; i++) {
        const z = 15 * i - (travel % 15);
        if (z < 5 || (travel + z) % 1680 >= 1380) continue;
        const k = h / z,
          origin = center(z) + side * 6.56 * k;
        const id = Math.round((z + travel) / 15);
        const power = m.levels.other * (0.49 + m.texture[id % 3]);
        c.save();
        c.translate(origin, horizon + k * (eye - 1.02));
        c.rotate(-side * (0.66 + 0.49 * Math.cos(t * 1.08 + id * 0.16)));
        const beam = c.createLinearGradient(0, 0, 0, -11 * k);
        beam.addColorStop(0, side < 0 ? '#b363ff' : '#ff8b32');
        beam.addColorStop(1, '#451eff00');
        c.fillStyle = beam;
        c.globalAlpha = Math.min(0.78, power);
        for (let j = 0; j < 3; j++) {
          c.beginPath();
          c.moveTo(0, 0);
          c.lineTo(-k * 0.22, -k * 11);
          c.lineTo(k * 0.22, -k * 11);
          c.fill();
          c.rotate(side * 0.16);
        }
        c.restore();
      }
      if (voice < 0.001) continue;
      traceRibbon(frame, side, center(143) - w * 0.5, envelope);
      for (const [width, opacity] of [
        [0.041, 0.13],
        [0.016, 0.32],
        [0.005, 0.95],
      ]) {
        c.lineWidth = h * width;
        c.strokeStyle = 'rgba(255,71,162,' + Math.min(1, opacity * voice * 1.6) + ')';
        c.stroke();
      }
    }
    c.restore();
    // In Party the beams and street lamps would wash out the lettering.
    if (signVisible) panels();
  }
  if (ride) c.restore();
  if (!desert) coupe(frame, party, lift * (party ? 2.36 : 1.65));
}

export function traceRibbon({ c, w, h, t, m }: Frame, side: number, bend: number, envelope: Float32Array) {
  const voice = m.levels.vocals;
  // The same control points feed both rails. Each curve meets the next
  // halfway between its controls, with a common tangent at the join.
  c.beginPath();
  c.lineJoin = 'round';
  c.lineCap = 'round';
  let prevX = 0,
    prevY = 0;
  // A tight turn can project the inner wall back over itself at the
  // horizon. Ease the bend out monotonically and run past both edges.
  const reach = Math.max(h, w * 0.54);

  for (let i = 0; i < envelope.length; i++) {
    const u = i / (envelope.length - 1);
    const x = w * 0.5 + bend * (1 - u) ** 2 + side * (h * 0.044 + reach * u);
    const y = h * (0.44 + u * (0.14 - 0.4 * envelope[i] - 0.15 * Math.sin(27 * u - 4 * t) * voice));
    if (i === 0) c.moveTo(x, y);
    else c.quadraticCurveTo(prevX, prevY, (prevX + x) / 2, (prevY + y) / 2);
    prevX = x;
    prevY = y;
  }
  c.lineTo(prevX, prevY);
}
