// The song never picks a costume. The selector and the renderer share these swatches.
export const skins = [
  { id: 'nova', label: 'Nova', colors: ['#ffbd23', '#32285a', '#42f8ff'] },
  { id: 'vesper', label: 'Vesper', colors: ['#ff478c', '#53268f', '#ffc9fd'] },
  { id: 'blaze', label: 'Blaze', colors: ['#f4f6ff', '#ec3439', '#ffb429'] },
  { id: 'echo', label: 'Echo', colors: ['#18d6bb', '#122e48', '#c7ff37'] },
] as const;
export type SkinId = typeof skins[number]['id'];
export const defaultSkin: SkinId = 'nova';
