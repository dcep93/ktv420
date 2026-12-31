import { beam, pool } from '../stageLight';

// Keep the original IDs so existing viewers keep their place in the picker.
export const skins = [
  { id: 'ny26', label: 'Garden', setting: 'New York arena', colors: ['#7942ff', '#03bfff', '#ffa349'] },
  { id: 'blaze', label: 'Fox Theatre', setting: 'Gilded stage', colors: ['#fb336b', '#ff9432', '#ffedb8'] },
  { id: 'echo', label: 'Lagoon', setting: 'Pier lights', colors: ['#0073ff', '#0affea', '#ff53c4'] },
  { id: 'nova', label: 'Nova', setting: 'Mountain lake', colors: ['#3d73ff', '#00ef9c', '#ffcb71'] },
  { id: 'vesper', label: 'Vesper', setting: 'Lantern forest', colors: ['#9f3cff', '#ff5372', '#ffc265'] },
  { id: 'midnight', label: 'Midnight', setting: 'Moonlit ruins', colors: ['#512cff', '#e53767', '#c2c9ff'] },
] as const;
export type SkinId = typeof skins[number]['id'];
export const defaultSkin: SkinId = 'ny26';

export function drawSwatch(canvas: HTMLCanvasElement, id: SkinId) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const colors = skins.find(item => item.id === id)!.colors;
  ctx.fillStyle = '#0a0816';
  ctx.fillRect(0, 0, 96, 96);
  for (let i = -3; i <= 3; i++) {
    const tint = colors[Math.abs(i) % 3];
    beam(ctx, 48 + i * 4, 80, 48 + i * 18, 0, 24, tint, 1);
    pool(ctx, 48 + i * 5, 78, 11, 8, tint, .9);
    beam(ctx, 48 + i * 12, 18 + 2 * i * i, 48 - i * 10, 80, 16, tint, .89);
  }
}
