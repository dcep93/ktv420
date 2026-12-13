import { seed, type ArtFrame } from './artSceneState';
import { musicalPulse } from './musicalMotion';

export function drawRockShow({ c, w, h, state }: ArtFrame) {
  const music = state.music,
    { bass, vocals, other, drums } = music.levels;
  if (Math.max(bass, vocals, other, drums) < 0.001) return;
  const size = Math.min(w, h),
    hit = musicalPulse(music, 'drums', 14);
  const bassDrive = Math.min(1, bass + musicalPulse(music, 'bass', 5) * 0.35);
  c.fillStyle = '#080711';
  c.fillRect(0, 0, w, h);
  const haze = c.createRadialGradient(w * 0.5, h * 0.75, 0, w * 0.5, h * 0.75, w * 0.6);
  haze.addColorStop(0, `rgba(38,92,116,${bass * 0.39})`);
  haze.addColorStop(1, 'rgba(20,25,45,0)');
  c.fillStyle = haze;
  c.fillRect(0, 0, w, h);
  // Floor fixtures cross through the overhead spots and leave the musicians in silhouette.
  const t = state.time;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const side of [-1, 1]) {
    const origin = w * (0.5 + side * 0.36);
    for (let i = 0; i < 8; i++) {
      const power = i % 2 ? other : Math.sqrt(bass);
      c.save();
      c.translate(origin, h * 0.817);
      c.rotate(-side * (0.06 + 0.14 * i + 0.26 * Math.sin(t * 0.81 + i * 0.12)));
      const g = c.createLinearGradient(0, 0, 0, -h);
      g.addColorStop(0, i % 2 ? '#d4aaff' : '#74f0ff');
      g.addColorStop(1, '#19307600');
      c.fillStyle = g;
      c.globalAlpha = power * 0.62;
      const width = h * (0.014 + 0.02 * music.texture[i % 3]);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(-width, -h);
      c.lineTo(width, -h);
      c.fill();
      c.restore();
    }
  }
  const back = c.createLinearGradient(0, h * 0.49, 0, h * 0.85);
  back.addColorStop(0, '#35174700');
  back.addColorStop(1, '#fa764e');
  c.globalAlpha = 0.23 + drums * 0.33 + hit * 0.38;
  c.fillStyle = back;
  c.fillRect(0, h * 0.49, w, h * 0.36);
  c.restore();
  for (let row = 0; row < 3; row++) {
    const y = h * (0.08 + row * 0.17),
      inset = w * (0.05 + row * 0.08);
    c.strokeStyle = '#252138';
    c.lineWidth = 2;
    for (const offset of [0, h * 0.014]) {
      c.beginPath();
      c.moveTo(inset, y + offset);
      c.lineTo(w * 0.5, y + h * 0.09 + offset);
      c.lineTo(w - inset, y + offset);
      c.stroke();
    }
    for (let i = 0; i <= 18; i++) {
      const p = i / 18,
        x = inset + (w - inset * 2) * p,
        yy = y + (1 - Math.abs(p * 2 - 1)) * h * 0.09;
      c.beginPath();
      c.moveTo(x, yy);
      c.lineTo(x + w * 0.012, yy + h * 0.014);
      c.stroke();
      const level = row === 0 ? other : row === 1 ? vocals : Math.pow(Math.min(1, hit + drums * 0.35), 0.7);
      if (level < 0.001 || (row === 0 && i % 2) || (row === 1 && (i % 2 === 0 || i < 3 || i > 15))) continue;
      // Harmonic fans open with texture; vocal spots gather and spread with phrases.
      // Percussion is a short, narrow downward accent, never a timed sweep.
      const spreadAngle =
        row === 0
          ? (p - 0.5) * (1 + music.texture[i % 3] * 2) + Math.sin(music.gestures.other.phase * 0.62 + i * 0.34) * 0.27
          : row === 1
            ? (p - 0.5) * (0.3 + vocals * 2) + Math.sin(music.gestures.vocals.phase) * vocals * 0.3
            : (p - 0.5) * 0.35;
      const endX = x + Math.sin(spreadAngle) * h * 0.7,
        endY = h * (row === 2 ? 0.72 : 0.96);
      const spread =
        size *
        (row === 0 ? 0.025 + music.texture[i % 3] * 0.06 : row === 1 ? 0.035 + vocals * 0.065 : 0.007 + hit * 0.026);
      const rgb = row === 0 ? '174,132,255' : row === 1 ? '255,157,207' : '255,231,185';
      c.save();
      c.globalCompositeOperation = 'lighter';
      const beam = c.createLinearGradient(x, yy, endX, endY);
      beam.addColorStop(0, `rgba(${rgb},${Math.min(1, level * 1.15)})`);
      beam.addColorStop(0.65, `rgba(${rgb},${level * 0.59})`);
      beam.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = beam;
      c.beginPath();
      c.moveTo(x - 1, yy);
      c.lineTo(x + 1, yy);
      c.lineTo(endX + spread, endY);
      c.lineTo(endX - spread, endY);
      c.closePath();
      c.fill();
      const radius = 5 + level * 11,
        fixture = c.createRadialGradient(x, yy, 0, x, yy, radius);
      fixture.addColorStop(0, `rgba(${rgb},${level})`);
      fixture.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = fixture;
      c.fillRect(x - radius, yy - radius, radius * 2, radius * 2);
      c.fillStyle = `rgba(${rgb},${level})`;
      c.beginPath();
      c.arc(x, yy, 1.4 + level * 1.8, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }
  if (bassDrive > 0.001) {
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let side = -1; side <= 1; side += 2) {
      const x = w * (0.5 + side * 0.42);
      for (let i = 0; i < 5; i++) {
        const y = h * (0.6 + 0.075 * i),
          r = size * (0.009 + 0.019 * bassDrive);
        const flare = c.createRadialGradient(x, y, 0, x, y, r * 3);
        flare.addColorStop(0, `rgba(152,244,255,${bassDrive})`);
        flare.addColorStop(1, 'rgba(24,163,255,0)');
        c.fillStyle = flare;
        c.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = w * (0.16 + i * 0.17),
        y = h * 0.815,
        radius = size * (0.04 + bassDrive * 0.4);
      c.save();
      c.translate(x, y);
      c.scale(1.5, 0.5);
      const wash = c.createRadialGradient(0, 0, 0, 0, 0, radius);
      wash.addColorStop(0, `rgba(90,223,232,${bassDrive * 0.75})`);
      wash.addColorStop(0.4, `rgba(74,152,226,${bassDrive * 0.4})`);
      wash.addColorStop(1, 'rgba(43,93,176,0)');
      c.fillStyle = wash;
      c.fillRect(-radius, -radius, radius * 2, radius * 2);
      c.restore();
    }
    c.restore();
  }

  const shadow = '#0d0a1a';
  function disk(x: number, y: number, r: number, ry = r) {
    c.fillStyle = shadow;
    c.beginPath();
    c.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
    c.fill();
  }
  function bar(x: number, y: number, x2: number, y2: number, width: number) {
    c.strokeStyle = shadow;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x2, y2);
    c.stroke();
  }
  c.save();
  c.translate(w * 0.5, h * 0.837);
  c.scale(size, size);
  // Raised drum kit and cymbals.
  c.save();
  c.translate(-0.09, -0.025);
  c.fillStyle = shadow;
  c.fillRect(-0.105, -0.069, 0.21, 0.096);
  disk(0, -0.126, 0.062);
  c.lineWidth = 0.004;
  c.strokeStyle = 'rgba(255,201,97,' + (0.22 + hit * 0.78) + ')';
  c.stroke();
  disk(0, -0.233, 0.022);
  bar(0, -0.229, 0, -0.17, 0.036);
  for (const sign of [-1, 1]) {
    const x = sign * 0.08;
    bar(x, -0.06, x, -0.207, 0.004);
    disk(x, -0.209 + hit * 0.009, 0.043, 0.006);
    disk(sign * 0.042, -0.177, 0.033, 0.024);
    bar(0, -0.18, x, -0.194 - hit * 0.048, 0.006);
  }
  c.restore();
  // Two guitarists and a vocalist, all anchored at their feet.
  for (const side of [-1, 0, 1]) {
    c.save();
    c.translate(side ? side * 0.32 : 0.096, 0);
    const lean = 0.014 * Math.sin(t * 2.3 + side) * (0.45 + other);
    for (const sign of [-1, 1]) bar(0.055 * sign, 0, lean, -0.128, 0.024);
    bar(lean, -0.128, lean * 2, -0.206, 0.056);
    disk(lean * 2, -0.25 + 0.013 * hit, 0.026, 0.034);
    if (side) {
      bar(-0.04 * side, -0.112, 0.119 * side, -0.214, 0.014);
      disk(-0.018 * side, -0.131, 0.055, 0.032);
      bar(lean, -0.202, 0.067 * side, -0.177, 0.016);
      bar(lean, -0.2, -0.04 * side, -0.13, 0.018);
    } else {
      bar(0.046, 0, 0.046, -0.241, 0.005);
      bar(0.024, -0.24, 0.062, -0.24, 0.009);
      bar(lean, -0.2, 0.043, -0.239, 0.018);
      bar(lean, -0.2, -0.066, -0.19 - 0.146 * vocals, 0.018);
    }
    c.restore();
  }
  c.restore();
  c.fillStyle = shadow;
  c.fillRect(0, h * 0.835, w, h * 0.012);
  for (let i = 0; i < 104; i++) {
    const x = w * (i / 103 + 0.004 * Math.sin(t * 1.5 + i)),
      r = size * (0.012 + 0.021 * seed(i + 51));
    const y = h * (0.885 + 0.074 * seed(i) - 0.027 * hit * seed(i + 8));
    disk(x, y, r, r * 1.18);
    disk(x, y + r * 3, r * 2, r * 2.7);
    if (i % 4 === 0) {
      const endX = x + size * 0.047 * Math.sin(t * 1.83 + i),
        endY = y - size * (0.06 + 0.098 * seed(i + 1) + 0.043 * drums);
      bar(x, y + r * 2, endX, endY, r * 0.66);
      disk(endX, endY, r * 0.49);
      for (const sign of [-1, 1]) bar(endX, endY, endX + sign * r * 0.45, endY - r, r * 0.23);
    }
  }
}
