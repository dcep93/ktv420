export const destinations = [
  'Terrapin Station',
  "Franklin's Tower",
  'Fennario',
  'Shakedown Street',
  'Gamehenge',
  'Top of the Hub',
  'Friendly Toast',
  'Beantown',
  "Toscanini's",
  'La Taqueria',
  'Pour House',
  'San Ho Won',
  'Lord Hobo',
  'Thelonious Monkfish',
  "Grendel's Den",
  'The Asgard',
  'Cafe Luna',
  'Border Cafe',
  'Mary Chung',
  "Yoshi's",
  '渋谷109',
  '思い出横丁',
  '山手線',
  'ドンキ',
  'ファミリーマート',
  'マクドナルド',
  "L'Industrie",
  'Son del North',
  'Sanmiwago',
  '銀記腸粉店',
  'Russ & Daughters',
  "Zabar's",
  'MacGuffins Bar',
  'Margaritaville',
  'Brooklyn Bowl',
  'Coffee to the People',
  'Hard Knox Cafe',
  'Whiz Burger',
  'Zeitgeist',
  'Trident',
  'Fancy Free',
  'Mineola',
  'La Sagrada Família',
  'California Adventure',
  '43.78725° N, 102.19097° E',
] as const;

// Shuffle once per page so seeking and revisiting the scene keep the signs stable.
const route = [...destinations];
for (let i = route.length - 1; i > 0; i--) {
  const j = Math.floor(Math.random() * (i + 1));
  [route[i], route[j]] = [route[j], route[i]];
}
export function destination(visible: number, side: number) {
  return route[(visible * 2 + (side > 0 ? 1 : 0)) % route.length];
}

export const signGreen = '#004132';
export const signFont = (size: number) =>
  `700 ${size}px "DIN Alternate", "Bahnschrift SemiCondensed", "Arial Narrow", "Roboto Condensed", sans-serif`;

function smoothstep(start: number, end: number, distance: number) {
  const u = Math.max(0, Math.min(1, (distance - start) / (end - start)));
  return u * u * (3 - 2 * u);
}

// Ease the whole gantry through reading distance. Match the road again at
// the horizon and overhead, and always pick the exit from its true distance.
export function signDepth(distance: number, zoom: boolean) {
  const overhead = zoom ? 24 : 14;
  const near = smoothstep(2, overhead, distance);
  const far = smoothstep(zoom ? 140 : 66, zoom ? 306 : 210, distance);
  const ease = (zoom ? .48 : .38) * near * (1 - far);
  return distance + (overhead - distance) * ease;
}
