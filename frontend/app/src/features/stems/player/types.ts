import type { MixerControl, MixerSnapshot } from '../../local/recording';
export type PlaybackFile = {
  name: string;
  path: string;
  blob: Blob;
};

export type PlaybackRecord = {
  artwork?: Blob;
  playbackGain?: number;
  createdAt?: number;
  md5: string;
  files: PlaybackFile[];
};

export type CachedTrackFile = PlaybackFile;

export type RecordingEventType =
  | "mixer_snapshot"
  | "record_start_snapshot"
  | "track_started"
  | "record_stop"
  | "transport_play"
  | "transport_pause"
  | "seek_commit"
  | "volume_change"
  | "volume_reset"
  | "mute_toggle"
  | "deafen_toggle"
  | "effect_type_change"
  | "effect_value_change"
  | "effect_reset"
  | "spotlight_toggle"
  | "visualizer_change";

export type RecordingEventPayload = Record<string, unknown> | null;

export type RecordingEvent = {
  type: RecordingEventType;
  trackTimeSeconds: number;
  payload?: RecordingEventPayload;
};

export type RecordingStartRequest = {
  trackTimeSeconds: number;
  snapshot: MixerSnapshot;
};

export type VisualizerType =
  | "choreo"
  | "beach"
  | "aquarium"
  | "scuba"
  | "rock-show"
  | "disco-ball"
  | "signal-loom"
  | "karaoke"
  | "ink-tank"
  | "resonance-plate"
  | "glassworks"
  | "stem-weather"
  | "night-city"
  | "stem-garden"
  | "stem-orbit"
  | "transient-trails"
  | "moire-silk"
  | "contour-drift"
  | "spectrogram"
  | "stereo-bloom"
  | "laser-ladders"
  | "spectrum-safari"
  | "time-ribbon"
  | "waveform-waterline"
  | "aurora-radar"
  | "mirror-peaks"
  | "pulse-grid"
  | "luminous-orbit"
  | "prism-bloom"
  | "cascade-horizon"
  | "nebula-trails"
  | "echo-lantern"
  | "ember-mandala"
  | "hippie-mirage"
  | "hollow-echoes"
  | "opal-current"
  | "solstice-waves"
  | "ripple-weave"
  | "ectoplasm"
  | "super-time-ribbon"
  | "pitch-ribbon"
  | "prismatic-turbine"
  | "kaleidoscope"
  | "highway"
  | "gta-6"
  | "gta-party"
  | "delay-pedal";

export type PlayerProps = {
  sceneTravel?: import('./visuals/sceneTravel').SceneTravel;
  combinedVisualizerExpanded: boolean;
  onCombinedVisualizerExpandedChange: (expanded: boolean) => void;
  initialSettings?: MixerSnapshot | null;
  onSettingsChange?: (settings: MixerSnapshot) => void;
  replaying?: boolean;
  keyboardPlayback?: boolean;
  mediaPlayback?: boolean;
  onControls?: (control: MixerControl | null) => void;
  masterVolume?: number;
  tempoSupported?: boolean;
  onPlaybackError?: (message: string) => void;
  record: PlaybackRecord;
  title?: string;
  artist?: string;
  lyrics?: import('../../local/lyrics').Lyrics | null;
  onSaveLyrics?: (lyrics: import('../../local/lyrics').Lyrics) => Promise<void>;
  trackMetadata?: Record<string, unknown> | null;
  unavailableMessage?: string;
  hasPreviousTrack?: boolean;
  hasNextTrack?: boolean;
  autoPlayOnReady?: boolean;
  onPreviousTrack?: () => void;
  onNextTrack?: () => void;
  onTrackEnd?: () => void;
  onAutoPlayOnReadyHandled?: () => void;
  isRecording?: boolean;
  onStartRecording?: (request: RecordingStartRequest) => Promise<boolean>;
  onStopRecording?: (event: RecordingEvent) => Promise<void>;
  onRecordingEvent?: (event: RecordingEvent) => void;
  onRegisterRecordingFlush?: (flush: (() => void) | null) => void;
};

export type Track = {
  id: string;
  name: string;
  path: string;
  isInput: boolean;
  url: string;
  blob: Blob;
};

export const PAST_WINDOW_SECONDS = 5;
export const FUTURE_WINDOW_SECONDS = 15;
export const AMPLITUDE_WINDOW_SECONDS = 0.05;
