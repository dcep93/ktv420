import { musicalHistory } from '../musicalMotion';
import { destination, signDepth, signFont, signGreen } from './destinations';
import { highwaySpeed, citySpeed, streetlightGain, partyHeight, partyBend, type PartyRide } from './drive';
import { glow, type Frame } from './foreground';
import { drawCoupe, roadHeading } from '../gta6Car';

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
  const depth = signDepth(distance, party);
  const poleScale = signVisible ? h / depth : 0;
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
    c.fillRect(center(depth) - span, y - 1.5 * signScale, 2 * span, 1.5 * signScale);
    c.fillStyle = '#cd8268';
    c.fillRect(center(depth) - span, y - 1.24 * signScale, 2 * span, 0.064 * signScale);
    for (const side of [-1, 1]) {
      const x = center(depth) + side * 8.1 * scale;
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
    c.translate(center(depth), signY);
    c.scale(signScale / 100, signScale / 100);
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * 335, -86);
      c.fillStyle = signGreen;
      c.fillRect(-300, -86, 600, 172);
      c.strokeStyle = '#b8e3ca';
      c.lineWidth = 5.5;
      c.strokeRect(-294, -80, 588, 160);
      c.textAlign = 'center';
      c.fillStyle = '#ffffff';
      c.font = signFont(76);
      c.fillText(destination(exit - Math.floor(exit / 4), side), 0, -10, 545);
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
    const gain = streetlightGain(z);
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
        gain * Math.min(1, 0.19 + 0.38 * drums + chase),
      );
      c.fillStyle = 'rgba(255,242,188,' + gain * Math.min(1, 0.4 + drums + 0.84 * chase) + ')';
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
  // Keep the camera bank active through the tire contact patches.
  if (!desert) {
    const axleY = h * (party ? .828 : .811);
    const axleZ = eye * h / (axleY - horizon);
    const offset = (z: number) => (center(z) - w * .5) * z / h;
    const yaw = roadHeading(offset, axleZ, 6.5);
    drawCoupe(c, {
      x: center(axleZ), y: axleY, horizon, halfWidth: Math.min(h * (party ? .133 : .147), w * .185), yaw,
      zoom: party, bass: m.levels.bass, beat: kick, other: m.levels.other, travel,
    });
  }
  if (ride) c.restore();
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
