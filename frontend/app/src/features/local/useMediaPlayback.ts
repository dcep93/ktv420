import { useEffect, useLayoutEffect, useRef } from 'react';
import { encodeFloat32Wav } from './audio/wav';

type Transport = {
  playing: boolean;
  toggle: () => void;
  previous?: () => void;
  next?: () => void;
  seek?: (seconds: number) => void;
};

export function bindMediaActions(session: MediaSession, get: () => Transport) {
  const registered: MediaSessionAction[] = [];
  const bind = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
    try {
      session.setActionHandler(action, handler);
      registered.push(action);
    } catch { /* Browsers support different subsets of the actions. */ }
  };
  bind('play', () => { const t = get(); if (!t.playing) t.toggle(); });
  bind('pause', () => { const t = get(); if (t.playing) t.toggle(); });
  if (get().previous) bind('previoustrack', () => get().previous?.());
  if (get().next) bind('nexttrack', () => get().next?.());
  if (get().seek) bind('seekto', ({ seekTime }) => {
    if (seekTime !== undefined && Number.isFinite(seekTime)) get().seek?.(seekTime);
  });
  return () => {
    for (const action of registered) session.setActionHandler(action, null);
  };
}

// Chrome can drop an AudioContext's media session when its output becomes silent.
// A regular media element retains the paused session for Resume. Only Web Audio
// plays the mix, so this adds no extra buffering or second copy of the song.
function createSessionAudio() {
  const silence = new Float32Array(8000 * 6);
  const wav = encodeFloat32Wav({ left: silence, right: silence, sampleRate: 8000 }, 1);
  const url = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
  const audio = new Audio(url);
  audio.loop = true;
  return {
    audio,
    dispose() {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      URL.revokeObjectURL(url);
    },
  };
}

type Options = Transport & {
  enabled: boolean;
  title: string;
  artist?: string;
  duration: number;
  position: number;
  tempo?: number;
};

export function useMediaPlayback(options: Options) {
  const latest = useRef(options);
  useLayoutEffect(() => { latest.current = options; });
  const { enabled, title, artist, playing, duration, position, tempo = 1 } = options;
  const session = enabled ? navigator.mediaSession : undefined;
  const helper = useRef<ReturnType<typeof createSessionAudio> | null>(null);
  const previous = !!options.previous, next = !!options.next, seek = !!options.seek;

  useEffect(() => {
    if (session) return bindMediaActions(session, () => latest.current);
  }, [session, previous, next, seek]);

  useEffect(() => {
    if (!session || typeof MediaMetadata === 'undefined') return;
    session.metadata = new MediaMetadata({ title, artist, album: 'ktv420' });
    return () => { session.metadata = null; };
  }, [session, title, artist]);

  useEffect(() => {
    if (!session) return;
    return () => {
      helper.current?.dispose();
      helper.current = null;
      session.playbackState = 'none';
      session.setPositionState?.();
    };
  }, [session]);

  useEffect(() => {
    if (!session) return;
    session.playbackState = playing ? 'playing' : 'paused';
    if (playing) {
      helper.current ??= createSessionAudio();
      // Autoplay restrictions on the helper must never block mixer playback.
      void helper.current.audio.play().catch(() => {});
    } else helper.current?.audio.pause();
  }, [session, playing]);

  // Publish the song clock instead of the silent loop's duration. The browser
  // interpolates between updates, including when background frames are throttled.
  const tick = playing ? Math.floor(position) : position;
  useEffect(() => {
    if (!session?.setPositionState || !(duration > 0) || !Number.isFinite(duration)) return;
    const seconds = latest.current.position;
    if (!Number.isFinite(seconds) || !Number.isFinite(tempo) || tempo <= 0) return;
    session.setPositionState({ duration, playbackRate: tempo, position: Math.min(duration, Math.max(0, seconds)) });
  }, [session, tick, duration, tempo, playing]);
}
