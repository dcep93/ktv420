import { defaultEffectSettings, type AudioEffectType } from './catalog';

/** Pitch class 0 is C. The key refers to the source before transposition. */
export type SongMusic = { bpm: number; tonic: number; minor: boolean };
export const fallbackMusic: SongMusic = { bpm: 120, tonic: 0, minor: false };

export function isSongMusic(value: unknown): value is SongMusic {
  if (!value || typeof value !== 'object') return false;
  const v = value as SongMusic;
  return (
    Number.isFinite(v.bpm) &&
    v.bpm >= 40 &&
    v.bpm <= 240 &&
    Number.isInteger(v.tonic) &&
    v.tonic >= 0 &&
    v.tonic < 12 &&
    typeof v.minor === 'boolean'
  );
}

export function capturedMusic(metadata?: Record<string, unknown> | null) {
  const separation = metadata?.separation as { music?: unknown } | undefined;
  return isSongMusic(separation?.music) ? separation.music : undefined;
}

export function transposedTonic(music: SongMusic | undefined, pitch: number) {
  return ((music ?? fallbackMusic).tonic + pitch + 12) % 12;
}

/** Earlier recordings carry explicit timings and have no song analysis. */
export function musicalParameters(
  effect: AudioEffectType,
  music?: SongMusic,
  pitch = 0,
  settings = defaultEffectSettings
) {
  return {
    bpm: music?.bpm ?? settings.bpm,
    beats: music ? (effect === 'reverse-echo' ? 1 : 0.5) : settings.beats,
    minor: music?.minor ? 1 : 0,
    tonic: transposedTonic(music, pitch),
  };
}
