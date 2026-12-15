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
