import { proscenium, sceneImage } from '../sceneImage';

// The IDs also identify stored preferences, storyboard links and artwork.
export const skins = [
  { id: 'ny26', label: 'Garden', colors: ['#7942ff', '#03bfff', '#ffa349'] },
  { id: 'blaze', label: 'Fox Theatre', colors: ['#fb336b', '#ff9432', '#ffedb8'] },
  { id: 'echo', label: 'Lagoon', colors: ['#0073ff', '#0affea', '#ff53c4'] },
  { id: 'nova', label: 'Nova', colors: ['#3d73ff', '#00ef9c', '#ffcb71'] },
  { id: 'vesper', label: 'Vesper', colors: ['#9f3cff', '#ff5372', '#ffc265'] },
  { id: 'midnight', label: 'Midnight', colors: ['#512cff', '#e53767', '#c2c9ff'] },
  { id: 'redrocks', label: 'Red Rocks', colors: ['#ff4935', '#ffa533', '#656bff'] },
  { id: 'abyss', label: 'Abyss', colors: ['#316bff', '#00f4db', '#d05eff'] },
  { id: 'orrery', label: 'Orrery', colors: ['#8650ff', '#ff985b', '#ffedb3'] },
  { id: 'kasbah', label: 'Kasbah', colors: ['#00c3ba', '#fb435a', '#ffbd4f'] },
  { id: 'neon', label: 'Neon Rain', colors: ['#f92979', '#00cfff', '#9852ff'] },
  { id: 'frost', label: 'Frost', colors: ['#2061ff', '#61e1ff', '#ced8ff'] },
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
