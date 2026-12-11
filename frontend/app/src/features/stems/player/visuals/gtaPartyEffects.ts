import { gta6VocalPhrase, type Gta6AudioFrame } from './gta6Audio';
import { gta6BassDrive } from './gta6Effects';
import { gta6Point, type Gta6Point, type Gta6View } from './gta6Route';

const tint = (rgb: string, alpha: number) => `rgba(${rgb},${Math.max(0, Math.min(1, alpha))})`;
function fill(c: CanvasRenderingContext2D, points: Gta6Point[], color: string) {
  c.beginPath();
  points.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
  c.closePath(); c.fillStyle = color; c.fill();
}
export { gta6FixtureEnergy } from './gta6Effects';
export function drawGtaPartyBassRoad(c: CanvasRenderingContext2D, v: Gta6View, d: number, near: number, far: number, audio: Gta6AudioFrame) {
  const level = gta6BassDrive(audio, true);
  if (!level || near > 300) return;
  const p = (z: number, side: number) => gta6Point(v, d, z, side, .025);
  for (const side of [-1, 1]) {
    fill(c, [p(near, side * (.96-level*.23)), p(far, side * (.96-level*.23)), p(far, side * 1.055), p(near, side * 1.055)], tint('10,215,255', level * .48));
    fill(c, [p(near, side * .96), p(far, side * .96), p(far, side * 1.045), p(near, side * 1.045)], tint('73,237,255', level * .65));
  }
  for (let i = 0; i < audio.bassHits.count; i++) {
    const age = audio.effectTime - audio.bassHits.times[i], center = v.carZ + age * 150;
    const front = Math.max(near, center - 9), back = Math.min(far, center + 9);
    if (front >= back) continue;
    const alpha = audio.bassHits.strengths[i] * (1 - age / 1.4) * .34;
    fill(c, [p(front, -.94), p(back, -.94), p(back, .94), p(front, .94)], tint('17,213,255', alpha));
  }
}
function sampleWave(audio: Gta6AudioFrame, world: number) {
  const phase = ((world % 96) + 96) % 96 / 96 * (audio.vocalSamples.length - 1);
  const i = Math.floor(phase), fraction = phase - i;
  return audio.vocalSamples[i] * (1 - fraction) + audio.vocalSamples[Math.min(i + 1, audio.vocalSamples.length - 1)] * fraction;
}
/** A thick, filled waveform ribbon follows each physical mid-height wall. */
export function drawGtaPartyVocalRibbons(c: CanvasRenderingContext2D, v: Gta6View, d: number, near: number, far: number, tunnel: boolean, audio: Gta6AudioFrame) {
  const level = audio.levels.vocals;
  // Below this depth the ribbon projects to less than a useful pixel at 210px.
  if (!level || near > 180) return;
  const wall = tunnel ? 1.115 : 1.22, center = tunnel ? 2.3 : 1.9;
  const steps = Math.max(1, Math.min(4, Math.ceil((far - near) / 4)));
  for (const side of [-1, 1]) {
    for (const halo of [true, false]) {
      if (halo && near > 100) continue;
      const thickness = halo ? .18 + level * .4 : .06 + level * .25;
      const points: Gta6Point[] = [];
      for (let j = 0; j <= steps; j++) {
        const z = near + (far - near) * j / steps;
        const phrase = gta6VocalPhrase(audio, Math.max(0,z-v.carZ)/60);
        points.push(gta6Point(v, d, z, side * wall, center + phrase * 2.8 + sampleWave(audio, d + z) * .8 + thickness));
      }
      for (let j = steps; j >= 0; j--) {
        const z = near + (far - near) * j / steps;
        const phrase = gta6VocalPhrase(audio, Math.max(0,z-v.carZ)/60);
        points.push(gta6Point(v, d, z, side * wall, center + phrase * 2.8 + sampleWave(audio, d + z) * .8 - thickness));
      }
      fill(c, points, tint(halo ? '247,43,160' : '255,104,199', level * (halo ? .4 : 1.6)));
    }
  }
}
/** Repeated architectural panels are split at painter sections and portals. */
export function drawGtaPartyWallPanels(c: CanvasRenderingContext2D, v: Gta6View, d: number, near: number, far: number, tunnel: boolean, audio: Gta6AudioFrame) {
  if (!audio.levels.other || near > 180) return;
  const wall = tunnel ? 1.11 : 1.48;
  const first = Math.floor((d + near) / 48), last = Math.floor((d + far) / 48);
  for (let block = first; block <= last; block++) {
    if (!tunnel) {
      const front = Math.max(near, block * 48 - d);
      const back = Math.min(far, block * 48 + 29 - d);
      if (front < back) for (const side of [-1, 1]) {
        const p = (z: number, y: number) => gta6Point(v, d, z, side * 1.49, y);
        fill(c, [p(front, 4.05), p(back, 4.05), p(back, 9.5), p(front, 9.5)], '#191d32');
        // Two restrained posts ground each billboard; section checks prevent
        // duplication and preserve the same depth/portal painter boundaries.
        for (const offset of [2, 27]) {
          const post = block * 48 + offset - d;
          if (post < near || post >= far) continue;
          const foot = p(post, 0), top = p(post, 4.05);
          c.beginPath(); c.moveTo(foot.x, foot.y); c.lineTo(top.x, top.y);
          c.strokeStyle = '#41475e'; c.lineWidth = Math.max(.7, foot.scale * .16); c.stroke();
        }
      }
    }
    for (let band = 0; band < 5; band++) {
      const front = Math.max(near, block * 48 + band * 6 - d);
      const back = Math.min(far, block * 48 + band * 6 + 4.8 - d);
      if (front >= back) continue;
      const level = audio.otherBands[band], bottom = 4.3, top = Math.min(9.65, bottom + .18 + level * 6.8);
      for (const side of [-1, 1]) {
        const p = (z: number, y: number) => gta6Point(v, d, z, side * wall, y);
        fill(c, [p(front, bottom), p(back, bottom), p(back, top), p(front, top)], tint(band % 2 ? '255,190,76' : '171,100,255', .15 * audio.levels.other + level * 1.3));
      }
    }
  }
}
/** City facades carry the same five independent broad-band meters. */
export function drawGtaPartyFacadePanels(c: CanvasRenderingContext2D, v: Gta6View, d: number, z: number, inner: number, outer: number, height: number, audio: Gta6AudioFrame) {
  if (!audio.levels.other) return;
  const p = (side: number, y: number) => gta6Point(v, d, z, side, y);
  for (let i = 0; i < 5; i++) {
    const left = inner + (outer - inner) * (.06 + i * .18), right = left + (outer - inner) * .13;
    const bottom = height * .25, top = bottom + height * Math.min(.69, .035 + audio.otherBands[i] * .8);
    fill(c, [p(left, bottom), p(right, bottom), p(right, top), p(left, top)], tint(i % 2 ? '255,190,76' : '171,100,255', .12 * audio.levels.other + audio.otherBands[i] * 1.3));
  }
}
