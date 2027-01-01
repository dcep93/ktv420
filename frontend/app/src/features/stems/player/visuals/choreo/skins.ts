import { proscenium, sceneImage } from '../sceneImage';

// The IDs also identify stored preferences, storyboard links and artwork.
export const skins = [
  { id: 'ny26', label: 'Garden' },
  { id: 'blaze', label: 'Fox Theatre' },
  { id: 'echo', label: 'Lagoon' },
  { id: 'nova', label: 'Nova' },
  { id: 'vesper', label: 'Vesper' },
  { id: 'midnight', label: 'Midnight' },
  { id: 'redrocks', label: 'Red Rocks' },
  { id: 'abyss', label: 'Abyss' },
  { id: 'orrery', label: 'Orrery' },
  { id: 'kasbah', label: 'Kasbah' },
  { id: 'neon', label: 'Neon Rain' },
  { id: 'frost', label: 'Frost' },
] as const;
export type SkinId = typeof skins[number]['id'];
export const defaultSkin: SkinId = 'ny26';

// Only the selected plate is fetched and decoded. The picker uses tiny previews.
const artwork = new Map(skins.map(({ id }) => [id, {
  landscape: id === 'blaze' ? proscenium : sceneImage(new URL(`../../../../../assets/venues/${id}.webp`, import.meta.url)),
  portrait: id === 'blaze' ? proscenium : sceneImage(new URL(`../../../../../assets/venues/portrait/${id}.webp`, import.meta.url)),
}] as const));

export function venueArt(id: SkinId, aspect = 2) {
  return artwork.get(id)![aspect < 1 ? 'portrait' : 'landscape'];
}

export function venueThumbnail(id: SkinId) {
  return new URL(`../../../../../assets/venues/thumbs/${id}.webp`, import.meta.url).href;
}
