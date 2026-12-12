import { spotifyContext } from './recording';
export type Recent = { path: string; row: number; id: string; seconds: number };
const key = 'ktv420.recent.v1';
export function recentTracks(): Recent[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(data))
      return data
        .filter(
          (r) =>
            r &&
            spotifyContext(r.path) &&
            Number.isSafeInteger(r.row) &&
            r.row >= 0 &&
            typeof r.id === 'string' &&
            Number.isFinite(r.seconds) &&
            r.seconds >= 0,
        )
        .slice(0, 12);
  } catch {
    /* Private browsing may block preferences. */
  }
  return [];
}
export function rememberPosition(next: Recent) {
  if (!spotifyContext(next.path)) return;
  const previous = recentTracks();
  if (
    previous[0]?.path === next.path &&
    previous[0]?.row === next.row &&
    previous[0]?.id === next.id &&
    previous[0]?.seconds === next.seconds
  )
    return;
  try {
    localStorage.setItem(
      key,
      JSON.stringify([next, ...previous.filter((r) => r.path !== next.path || r.row !== next.row)].slice(0, 12)),
    );
  } catch {
    /* Playback takes priority. */
  }
}
