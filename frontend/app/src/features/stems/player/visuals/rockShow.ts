import { type ArtFrame } from './artSceneState';
import { musicalPulse } from './musicalMotion';

export function drawRockShow({ c, w, h, state }: ArtFrame) {
  const music = state.music, { bass, vocals, other, drums } = music.levels;
  if (Math.max(bass, vocals, other, drums) < .001) return;
  const size = Math.min(w, h), hit = musicalPulse(music, 'drums', 14);
  const bassDrive = Math.min(1, bass + musicalPulse(music, 'bass', 5) * .35);
  c.fillStyle = '#080711'; c.fillRect(0, 0, w, h);
  const haze = c.createRadialGradient(w * .5, h * .75, 0, w * .5, h * .75, w * .6);
  haze.addColorStop(0, `rgba(38,92,116,${bass * .18})`); haze.addColorStop(1, 'rgba(20,25,45,0)');
  c.fillStyle = haze; c.fillRect(0, 0, w, h);
  for (let row = 0; row < 3; row++) {
    const y = h * (.08 + row * .17), inset = w * (.05 + row * .08);
    c.strokeStyle = '#252138'; c.lineWidth = 2;
    for (const offset of [0, h * .014]) {
      c.beginPath(); c.moveTo(inset, y + offset); c.lineTo(w * .5, y + h * .09 + offset); c.lineTo(w - inset, y + offset); c.stroke();
    }
    for (let i = 0; i <= 18; i++) {
      const p = i / 18, x = inset + (w - inset * 2) * p, yy = y + (1 - Math.abs(p * 2 - 1)) * h * .09;
      c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w * .012, yy + h * .014); c.stroke();
      const level = row === 0 ? other : row === 1 ? vocals : Math.pow(Math.min(1, hit + drums * .35), .7);
      if (level < .001 || (row === 0 && i % 2) || (row === 1 && (i%2===0 || i<3 || i>15))) continue;
      // Harmonic fans open with texture; vocal spots gather and spread with phrases.
      // Percussion is a short, narrow downward accent, never a timed sweep.
      const spreadAngle = row === 0 ? (p - .5) * (1 + music.texture[i % 3] * 2) + Math.sin(music.gestures.other.phase*.62+i*.34)*.27
        : row === 1 ? (p - .5) * (.3 + vocals * 2) + Math.sin(music.gestures.vocals.phase) * vocals * .3 : (p - .5) * .35;
      const endX = x + Math.sin(spreadAngle) * h * .7, endY = h * (row === 2 ? .72 : .96);
      const spread = size * (row === 0 ? .025 + music.texture[i % 3] * .06 : row === 1 ? .035 + vocals * .065 : .007 + hit * .013);
      const rgb = row === 0 ? '174,132,255' : row === 1 ? '255,157,207' : '255,231,185';
      c.save(); c.globalCompositeOperation = 'lighter';
      const beam = c.createLinearGradient(x, yy, endX, endY);
      beam.addColorStop(0, `rgba(${rgb},${Math.min(1, level * 1.15)})`); beam.addColorStop(.65, `rgba(${rgb},${level * .4})`); beam.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = beam; c.beginPath(); c.moveTo(x - 1, yy); c.lineTo(x + 1, yy); c.lineTo(endX + spread, endY); c.lineTo(endX - spread, endY); c.closePath(); c.fill();
      const radius = 5 + level * 11, fixture = c.createRadialGradient(x, yy, 0, x, yy, radius);
      fixture.addColorStop(0, `rgba(${rgb},${level})`); fixture.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = fixture; c.fillRect(x - radius, yy - radius, radius * 2, radius * 2);
      c.fillStyle = `rgba(${rgb},${level})`; c.beginPath(); c.arc(x, yy, 1.4 + level * 1.8, 0, Math.PI * 2); c.fill();
      c.restore();
    }
  }
  if (bassDrive > .001) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for(let side=-1;side<=1;side+=2) {
      const x=w*(.5+side*.42);
      for(let i=0;i<5;i++) {
        const y=h*(.6+.075*i), r=size*(.009+.019*bassDrive);
        const flare=c.createRadialGradient(x,y,0,x,y,r*3);
        flare.addColorStop(0,`rgba(152,244,255,${bassDrive})`);
        flare.addColorStop(1,'rgba(24,163,255,0)');
        c.fillStyle=flare;c.fillRect(x-r*3,y-r*3,r*6,r*6);
      }
    }
    for (let i = 0; i < 5; i++) {
      const x = w * (.16 + i * .17), y = h * .94, radius = size * (.04 + bassDrive * .4);
      c.save(); c.translate(x, y); c.scale(1.5, .5);
      const wash = c.createRadialGradient(0, 0, 0, 0, 0, radius);
      wash.addColorStop(0, `rgba(90,223,232,${bassDrive * .75})`); wash.addColorStop(.4, `rgba(74,152,226,${bassDrive * .4})`); wash.addColorStop(1, 'rgba(43,93,176,0)');
      c.fillStyle = wash; c.fillRect(-radius, -radius, radius * 2, radius * 2); c.restore();
    }
    c.restore();
  }
}
