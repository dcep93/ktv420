import { stemRoles, type ArtFrame } from './artSceneState';
import { sceneColors } from './stemScene';
import { musicNoteArtwork, type PlateArtwork } from './plateArtwork';

const artworkGroups = new WeakMap<PlateArtwork, number[][]>();
function groupsFor(artwork: PlateArtwork) {
  let groups = artworkGroups.get(artwork);
  if (!groups) {
    groups = Array.from({ length: 4 }, () => [] as number[]);
    for (let i = 0; i < artwork.grains.length; i += 4) groups[artwork.grains[i + 3]].push(i);
    artworkGroups.set(artwork, groups);
  }
  return groups;
}

// Bake each fixed color once. Keeping separate transparent plates makes
// muting exact and avoids rebuilding thousands of paths on each TV frame.
const layers = new WeakMap<PlateArtwork, OffscreenCanvas[]>();
const previews = new WeakMap<PlateArtwork, OffscreenCanvas[]>();
function plateLayers(artwork: PlateArtwork, groups: number[][], compact: boolean) {
  if (typeof OffscreenCanvas === 'undefined') return;
  const cache = compact ? previews : layers;
  let cached = cache.get(artwork);
  if (cached) return cached;
  cached = [];
  const pitch = compact ? 1 : 6;
  for (let role = 0; role < 4; role++) {
    const tile = new OffscreenCanvas(artwork.width * pitch, artwork.height * pitch);
    const ctx = tile.getContext('2d');
    if (!ctx) return;
    // Equal grain counts can still hide an entire stem in the darkest
    // quarter of a sleeve. Lift coverage there, keeping outlines anchored.
    const mean = groups[role].reduce((sum,i)=>sum+artwork.grains[i+2],0)/Math.max(1,groups[role].length);
    const lift = Math.max(1,Math.min(2.2,.52/Math.max(.01,mean)));
    ctx.fillStyle = 'rgb(' + sceneColors[stemRoles[role]] + ')';
    for (const i of groups[role]) {
      const x = artwork.grains[i] * tile.width, y = artwork.grains[i+1] * tile.height;
      // Below three display pixels per grain, integrate coverage instead of
      // undersampling a regular grid and introducing moiré.
      const weight = Math.min(1, artwork.grains[i+2]*lift);
      if (compact) {
        ctx.globalAlpha = Math.pow(weight, .65);
        ctx.fillRect(Math.floor(x), Math.floor(y), 1, 1);
        continue;
      }
      const size = Math.sqrt(weight) * pitch * .95;
      ctx.globalAlpha = .88;
      ctx.fillRect(x-size/2, y-size/2, size, size);
      ctx.globalAlpha = .43;
      ctx.fillRect(x-size/2, y-size/2, size, size*.22);
      ctx.globalAlpha = 1;
    }
    cached.push(tile);
  }
  cache.set(artwork, cached);
  return cached;
}

export function drawPlate({ c, w, h, state }: ArtFrame, artwork: PlateArtwork = musicNoteArtwork) {
  const scale = Math.min(w * .9 / artwork.width, h * .91 / artwork.height);
  const width = artwork.width * scale, height = artwork.height * scale;
  const left = (w - width) / 2, top = (h - height) / 2;
  const groups = groupsFor(artwork);
  const tiles = plateLayers(artwork, groups, scale * (c.canvas?.width / w || 1) < 3);
  let totalEnergy = 0;
  for (let role = 0; role < 4; role++) {
    const level = Math.max(0, Math.min(1, state.audio.levels[stemRoles[role]]));
    totalEnergy += level * level;
  }
  for (let role = 0; role < 4; role++) {
    const indices = groups[role];
    const level = Math.max(0, Math.min(1, state.audio.levels[stemRoles[role]]));
    if (!indices.length || level <= 0) continue;
    // Dominant stems get a visibility lift, capped by their absolute level.
    // Smoothed energy shares exclude Original and preserve fader changes.
    const share = level * level / totalEnergy;
    const opacity = level ** 3 + share * (level - level ** 3);
    if (tiles) {
      c.save();
      c.imageSmoothingQuality = 'high';
      // Approximate linear-light compositing on the dark sRGB background.
      // The artwork carries coverage as well as the audio opacity.
      c.globalAlpha = Math.pow(opacity, 1/2.2);
      c.drawImage(tiles[role], left, top, width, height);
      c.restore();
      continue;
    }
    c.fillStyle = `rgba(${sceneColors[stemRoles[role]]},${opacity})`; c.beginPath();
    for (const i of indices) {
      // Fixed cells cannot overlap. Audio changes opacity, never color or location.
      const grain = scale * .92 * Math.sqrt(artwork.grains[i + 2]);
      const x = left + artwork.grains[i] * width, y = top + artwork.grains[i + 1] * height;
      c.rect(x - grain / 2, y - grain / 2, grain, grain);
    }
    c.fill();
  }
}
