import outOfTheWoods from './out-of-the-woods.json';
import { compileScore, type ChoreoScore } from './score';

export type RegisteredChoreo = {
  label: string;
  hint: string;
  score: ChoreoScore;
};

// Keep alternate recordings, covers and live versions separate. Only the
// bundled demo has a fixed ID across libraries.
const registry = [
  {
    ids: ['demo-v1'],
    title: 'Out Of The Woods',
    artist: 'Taylor Swift',
    label: 'Afterglow',
    hint: 'Seven moving trusses, live drums and a vocal fan',
    data: outOfTheWoods,
  },
];

function normalize(text = '') {
  return text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
}

// A malformed edit should disable only that score, never the entire mixer.
const pieces = registry.flatMap(({ ids, title, artist, label, hint, data }) => {
  try {
    const piece = { label, hint, score: compileScore(data) };
    return [{ ids, title: normalize(title), artist: normalize(artist), piece }];
  } catch (error) {
    console.error(`Invalid choreography for ${label}`, error);
    return [];
  }
});

export function registeredChoreo(recordId: string, title?: string, artist?: string): RegisteredChoreo | undefined {
  const song = normalize(title), credit = normalize(artist);
  return pieces.find(entry => entry.ids.includes(recordId) ||
    (entry.title === song && entry.artist === credit))?.piece;
}
