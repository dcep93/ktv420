// Each choice owns both the crew's wardrobe and the interpretation of the song's stage directions.
export const skins = [
  { id: 'nova', label: 'Nova', setting: 'Mountain lake', colors: ['#ffbd23', '#32285a', '#42f8ff'] },
  { id: 'vesper', label: 'Vesper', setting: 'Lantern forest', colors: ['#ff478c', '#53268f', '#ffc9fd'] },
  { id: 'blaze', label: 'Blaze', setting: 'Night circuit', colors: ['#f4f6ff', '#ec3439', '#ffb429'] },
  { id: 'echo', label: 'Echo', setting: 'Neon grid', colors: ['#18d6bb', '#122e48', '#c7ff37'] },
  { id: 'midnight', label: 'Midnight', setting: 'Moonlit cemetery', colors: ['#f21c33', '#151327', '#ffe786'] },
  { id: 'ny26', label: 'NY ’26', setting: 'New York arena', colors: ['#ffefce', '#075bc3', '#ff832b'] },
] as const;
export type SkinId = typeof skins[number]['id'];
export const defaultSkin: SkinId = 'nova';
