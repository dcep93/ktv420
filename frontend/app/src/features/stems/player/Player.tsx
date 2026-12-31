import { stemRole } from './visuals/stemScene';
import { calibrateVisuals, createVisualBranch, stereoEnvelopeAt } from './visuals/analysis';
import { capturedMusic, fallbackMusic, type SongMusic } from './effects/music';
import { minModulationDuration } from './effects/songAnalysis';
import { melodyForStem } from './effects/leadClient';
import { musicForBuffers } from './effects/musicClient';
import { useMediaPlayback } from '../../local/useMediaPlayback';
import { useSpacePlayback } from '../../local/useSpacePlayback';
import { loadPlateArtwork, type PlateArtwork } from './visuals/plateArtwork';
import { LyricOverlay, LyricToggles } from './LyricOverlay';
import { captureStartSeconds } from '../../local/captureAlignment';
import { CombinedVisualizerPanel } from './CombinedVisualizerPanel';
import { settingsForTracks } from './mixerSettings';
import { changeStemVolume, toggleStemFlag } from './stemVolumeControl';
import { preloadSceneImages, sceneImageReady } from './visuals/sceneImage';
import { resizeVisualizer, canvasVisible } from './visuals/canvas';
import { createStereoTap, type StereoTap } from './visuals/analysis';
import { drawSpectrogram, resetSpectrogram } from './visuals/spectrogram';
import { drawStereoBloom } from './visuals/stereoBloom';
import { MixTools } from './MixTools';
import { isCombinedVisualizer, drawCombinedVisualizer, resetCombinedVisualizer } from './visuals/combinedVisualizers';
import { useChoreoSkin } from './useChoreoSkin';
import { registeredChoreo } from './visuals/choreo/registry';
import { getLogarithmicVolumeGain } from './mixerGain';
import { connectStemEffects } from './stemGraph';
import { playbackBudget, prepareStem } from './prepareStem';
import { TempoEngine } from './tempoEngine';
import { createMasterAudio, type MasterAudio } from './masterAudio';
import { validTempo, validPitch, outputContextTime } from './tempo';
import type { MixerControl, MixerSnapshot } from '../../local/recording';
import {
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  cacheChordTimeline,
  getCachedChordTimeline,
} from "../services/indexedDbClient";
import {
  applyAudioEffect, setStemGain, transposedTonic,
  audioEffectOptions,
  type AudioEffectType,
  createEffectNodes, isHarmonizer, prepareAudioEffects, disposeAudioEffects, defaultEffectSettings, type EffectSettings, isAudioEffect,
  type EffectNodes,
  getDefaultEffectValue,
} from "./audioEffects";
import {
  analyzeChordTimeline,
  CHORD_ANALYZER_VERSION,
  chordAtTime,
  type ChordSnapshot,
} from "./chordAnalyzer";
import { formatPlaybackTime } from "./time";
import { TrackRow } from "./TrackRow";
import {
  type CachedTrackFile,
  type PlayerProps,
  type RecordingEvent,
  type RecordingEventPayload,
  type RecordingEventType,
  type Track,
  type VisualizerType,
} from "./types";
import { visualizerOptions, supportsVisualizer, visualizerForSong, visualizerGroupsFor } from "./visualizerOptions";
import { PitchTimelineClient } from './visuals/pitchTimelineClient';
import { drawVisualizer, resetVisualizerState } from "./visualizers";
import { ribbonSeekTime } from "./visuals/ribbonTimeline";

type SpotlightIntent =
  | {
    kind: "input";
  }
  | {
    kind: "output";
    name: string;
  };
// Old recordings can contain the former selector step. Both levels mean expanded.
type SpotlightState = {
  intent: SpotlightIntent;
  level: "track" | "track-with-selectors";
};

export default function Player({
  record, sceneTravel, replaying = false, keyboardPlayback = true, mediaPlayback = true, onControls, initialSettings, onSettingsChange,
  combinedVisualizerExpanded, onCombinedVisualizerExpandedChange,
  masterVolume = 1, tempoSupported = true, onPlaybackError,
  title, artist,
  trackMetadata, lyrics, onSaveLyrics,
  unavailableMessage,
  hasPreviousTrack = false,
  hasNextTrack = false,
  autoPlayOnReady = false,
  onPreviousTrack,
  onNextTrack,
  onTrackEnd,
  onAutoPlayOnReadyHandled,
  isRecording = false,
  onStartRecording,
  onStopRecording,
  onRecordingEvent,
  onRegisterRecordingFlush,
}: PlayerProps) {
  const inheritedSettings = useRef(initialSettings);
  const controlsCallback = useRef(onControls); controlsCallback.current=onControls;
  useEffect(() => () => controlsCallback.current?.(null), []);
  const playbackErrorRef = useRef(onPlaybackError);
  useEffect(() => { playbackErrorRef.current = onPlaybackError; }, [onPlaybackError]);
  const [transportError, setTransportError] = useState('');
  const playbackEpoch = useRef(0);
  const masterGain = useRef<GainNode | null>(null);
  const masterAudio = useRef<MasterAudio | null>(null);
  const engine = useRef<TempoEngine | null>(null);
  const playbackEnded = useRef<() => void>(() => {});
  const [engineReady, setEngineReady] = useState(false);
  const [tempo, setTempo] = useState(initialSettings?.tempo ?? 1);
  const [pitch, setPitch] = useState(initialSettings?.pitch ?? 0);
  const tempoRef = useRef(tempo), pitchRef = useRef(pitch);
  // The library may refresh its metadata object while the same song plays.
  const musicJson = useMemo(() => JSON.stringify(capturedMusic(trackMetadata)), [trackMetadata]);
  const captureMusic = useMemo<SongMusic | undefined>(() =>
    musicJson ? JSON.parse(musicJson) : undefined, [musicJson]);
  const musicRef = useRef<SongMusic | undefined>(captureMusic ?? fallbackMusic);
  const fromRecording = useRef(false);
  const applyTempoPitch = useCallback((rate: number, semitones: number) => {
    if (!validTempo(rate) || !validPitch(semitones)) throw new Error('Invalid tempo or pitch.');
    engine.current?.set(rate, semitones);
    const context=audioCtxRef.current;
    if(context)Object.values(effectNodesRef.current).forEach(nodes=>{
      if (!nodes.harmony) nodes.node.parameters.get('tonic')!.setValueAtTime(transposedTonic(musicRef.current,semitones),context.currentTime);
      nodes.node.parameters.get('tempo')!.setValueAtTime(rate,context.currentTime);
    });
    tempoRef.current = rate; pitchRef.current = semitones;
    setTempo(rate); setPitch(semitones); visualRevision.current++;
  }, []);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volumes, setVolumes] = useState<Record<string, number>>({});
  const pitchTimelines = useRef<PitchTimelineClient | null>(null);
  const [amplitudeEnvelopes, setAmplitudeEnvelopes] = useState<
    Record<string, number[]>
  >({});
  const [amplitudeMaximums, setAmplitudeMaximums] = useState<
    Record<string, number>
  >({});
  const [requestedVisualizer, setRequestedVisualizer] = useState<VisualizerType>(
    (initialSettings?.visualizer as VisualizerType) ?? visualizerOptions[0].value
  );
  const trackTitle = title || (typeof trackMetadata?.trackName === 'string' ? trackMetadata.trackName : undefined);
  const trackArtist = artist || (typeof trackMetadata?.trackArtist === 'string' ? trackMetadata.trackArtist : undefined);
  const choreo = useMemo(() => registeredChoreo(record.md5, trackTitle, trackArtist), [record.md5, trackTitle, trackArtist]);
  const choreoSkin = useChoreoSkin();
  const skinId = choreoSkin.current.id;
  const captureOffset = captureStartSeconds(trackMetadata);
  const visualizerType = visualizerForSong(requestedVisualizer, choreo);
  const watching = combinedVisualizerExpanded && isCombinedVisualizer(visualizerType);
  const groups = useMemo(() => visualizerGroupsFor(choreo), [choreo]);
  const availableVisualizers = useMemo(() => groups.flatMap(group => group.options), [groups]);
  const visualizerLabel = visualizerType === 'choreo' && choreo
    ? `${choreo.label} · ${choreoSkin.current.label}`
    : availableVisualizers.find(option => option.value === visualizerType)?.label;
  const [trackMuteStates, setTrackMuteStates] = useState<
    Record<string, boolean>
  >({});
  const [trackDeafenStates, setTrackDeafenStates] = useState<
    Record<string, boolean>
  >({});
  const [trackLockStates, setTrackLockStates] = useState<Record<string, boolean>>({});
  const trackLockStatesRef = useRef<Record<string, boolean>>({});
  const [leadStatus, setLeadStatus] = useState<Record<string, string>>({});
  const [effectValues, setEffectValues] = useState<Record<string, number>>({});
  const [effectTypes, setEffectTypes] = useState<
    Record<string, AudioEffectType>
  >({});
  const [readyTrackIds, setReadyTrackIds] = useState<string[]>([]);
  const [showLyrics, setShowLyrics] = useState(false);
  const [showChords, setShowChords] = useState(false);
  // Old recordings selected Karaoke as a scene. Keep its words on Ink Tank.
  const lyricsVisible = showLyrics || requestedVisualizer === 'karaoke';
  const [chordTimeline, setChordTimeline] = useState<ChordSnapshot[]>([]);
  const [chordStatus, setChordStatus] = useState("");
  const harmonicRun = useRef<AbortController | null>(null);
  const [isHarmonicAnalysisRunning, setIsHarmonicAnalysisRunning] =
    useState(false);
  const [spotlightState, setSpotlightState] =
    useState<SpotlightState | null>((initialSettings?.spotlight as SpotlightState) ?? null);
  const volumesRef = useRef<Record<string, number>>({});
  const trackMuteStatesRef = useRef<Record<string, boolean>>({});
  const trackDeafenStatesRef = useRef<Record<string, boolean>>({});
  const effectValuesRef = useRef<Record<string, number>>({});
  const [effectSettings,setEffectSettings] = useState<Record<string,EffectSettings>>({});
  const effectSettingsRef = useRef<Record<string,EffectSettings>>({});
  const effectTypesRef = useRef<Record<string, AudioEffectType>>({});
  const isRecordingRef = useRef(isRecording);
  const onRecordingEventRef = useRef(onRecordingEvent);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const buffersRef = useRef<Record<string, AudioBuffer>>({});
  const gainNodesRef = useRef<Record<string, GainNode>>({});
  const effectNodesRef = useRef<Record<string, EffectNodes>>({});
  const analysisBranchesRef = useRef<Record<string, ReturnType<typeof createVisualBranch>>>({});
  const vocalPitch = useRef<HTMLCanvasElement>(null);
  const combinedCanvas = useRef<HTMLCanvasElement | null>(null);
  const combinedNeedsResize = useRef(true);
  const visualRevision = useRef(0);
  useEffect(preloadSceneImages, []);
  useEffect(() => { visualRevision.current++; }, [trackMuteStates, trackDeafenStates]);
  const canvasRefs = useRef<Record<string, HTMLCanvasElement | null>>({});
  const visualCanvases = useCallback(() =>
    [...Object.values(canvasRefs.current), combinedCanvas.current, vocalPitch.current]
      .filter((c): c is HTMLCanvasElement => !!c), []);
  const drawAnimationFrameRef = useRef<number | null>(null);
  const timeAnimationFrameRef = useRef<number | null>(null);
  const seekPointerIdRef = useRef<number | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const startAtCtxTimeRef = useRef(0);
  const startOffsetRef = useRef(0);
  const hasHandledPlaybackEndRef = useRef(false);
  const hasAttemptedAutoPlayOnReadyRef = useRef(false);
  const spotlightModeKeyRef = useRef("default");
  const pausedAtPerformanceTimeRef = useRef<number | null>(null);
  const debouncedRecordingEventsRef = useRef(
    new Map<string, { timeoutId: number; event: RecordingEvent }>()
  );

  const tracks = useMemo<Track[]>(() => {
    return record.files
      .filter(
        (file: CachedTrackFile) => !file.name.toLowerCase().endsWith(".json")
      )
      .map((file: CachedTrackFile, index: number) => ({
        id: `${record.md5}-${index}`,
        name: file.name,
        path: file.path,
        isInput: file.path.includes("/input/"),
        url: URL.createObjectURL(file.blob),
        blob: file.blob,
      }))
      .sort((a, b) => {
        if (a.isInput === b.isInput) {
          return a.name.localeCompare(b.name);
        }

        return a.isInput ? -1 : 1;
      });
  }, [record]);

  const inputTrack = useMemo(
    () =>
      tracks.find(
        (track) => track.isInput && track.name.toLowerCase().endsWith(".mp3")
      ) ??
      tracks.find((track) => track.isInput) ??
      null,
    [tracks]
  );
  const vocal = useMemo(() => tracks.find(t => stemRole(t.name, t.isInput) === 'vocals'), [tracks]);
  const harmonyTracks = useMemo(() => {
    const backing = tracks.find(t => !t.isInput && /^other\.(mp3|wav)$/i.test(t.name));
    const bass = tracks.find(t => !t.isInput && /^bass\.(mp3|wav)$/i.test(t.name));
    if (backing && bass) return [backing, bass];
    return inputTrack ? [inputTrack] : [];
  }, [tracks, inputTrack]);
  const spotlightTrack = useMemo(() => {
    const spotlightIntent = spotlightState?.intent;

    if (!spotlightIntent) {
      return null;
    }

    if (spotlightIntent.kind === "input") {
      return inputTrack;
    }

    return (
      tracks.find(
        (track) => !track.isInput && track.name === spotlightIntent.name
      ) ?? null
    );
  }, [inputTrack, spotlightState, tracks]);
  const spotlightTrackId = isCombinedVisualizer(visualizerType) ? null : spotlightTrack?.id ?? null;
  const spotlightModeKey = spotlightTrackId ?? "default";
  const primaryTrack = tracks.find((track) => track.isInput) ?? tracks[0];
  const playerTitle = title ?? primaryTrack?.name ?? "Playback";
  const currentChord = chordAtTime(chordTimeline, currentTime);
  const harmonyReady = harmonyTracks.every(track => readyTrackIds.includes(track.id));

  const trackLookup = useMemo(() => {
    return tracks.reduce<Record<string, Track>>((lookup, track) => {
      lookup[track.id] = track;
      return lookup;
    }, {});
  }, [tracks]);

  useEffect(() => {
    console.log("Loaded track metadata", {
      trackId: record.md5,
      metadata: trackMetadata ?? null,
    });
  }, [record.md5, trackMetadata]);

  useLayoutEffect(() => {
    volumesRef.current = volumes;
  }, [volumes]);

  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  useEffect(() => {
    onRecordingEventRef.current = onRecordingEvent;
  }, [onRecordingEvent]);

  useLayoutEffect(() => {
    trackMuteStatesRef.current = trackMuteStates;
  }, [trackMuteStates]);

  useLayoutEffect(() => {
    trackDeafenStatesRef.current = trackDeafenStates;
  }, [trackDeafenStates]);

  useLayoutEffect(() => {
    effectValuesRef.current = effectValues;
  }, [effectValues]);

  useLayoutEffect(() => {
    effectTypesRef.current = effectTypes;
  }, [effectTypes]);

  useEffect(() => {
    if (!spotlightTrackId) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    const previousOverscrollBehavior = document.body.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";

    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousOverscrollBehavior;
    };
  }, [spotlightTrackId]);

  useEffect(() => {
    if (
      tracks.length > 0 &&
      spotlightState?.intent.kind === "output" &&
      !spotlightTrackId
    ) {
      setSpotlightState(null);
    }
  }, [spotlightState, spotlightTrackId, tracks.length]);

  useEffect(() => {
    if (spotlightModeKeyRef.current === spotlightModeKey) {
      return;
    }

    spotlightModeKeyRef.current = spotlightModeKey;

    const resetCanvases = () => {
      Object.values(canvasRefs.current).forEach((canvas) => {
        if (!canvas) {
          return;
        }

        resetVisualizerState(canvas);

        const context = canvas.getContext("2d");
        context?.clearRect(0, 0, canvas.width, canvas.height);
      });
    };

    resetCanvases();
    const animationFrame = window.requestAnimationFrame(resetCanvases);

    return () => window.cancelAnimationFrame(animationFrame);
  }, [spotlightModeKey]);

  const ensureAudioContext = useCallback(() => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
      masterGain.current = audioCtxRef.current.createGain();
      masterGain.current.gain.value = 0;
      masterGain.current.connect(audioCtxRef.current.destination);
      masterAudio.current = createMasterAudio(audioCtxRef.current);
      masterAudio.current.output.connect(masterGain.current);
    }

    return audioCtxRef.current;
  }, []);

  const stopAllSources = useCallback(() => {
    playbackEpoch.current++;
    engine.current?.pause();
  }, []);

  const applyStemLevels = useCallback((trackId: string, initial = false) => {
    const fader = gainNodesRef.current[trackId], visuals = analysisBranchesRef.current[trackId];
    if (!fader || !visuals) return;

    const solo = trackDeafenStatesRef.current;
    const enabled = !trackMuteStatesRef.current[trackId] && (solo[trackId] || !Object.values(solo).some(Boolean));
    visuals.enabled = enabled;
    const gain = enabled ? getLogarithmicVolumeGain(volumesRef.current[trackId] ?? 1) : 0;
    setStemGain(fader, effectNodesRef.current[trackId], gain, fader.context.currentTime, initial);
  }, []);

  const applyEffectValue = useCallback(
    (trackId: string, value?: number, effectOverride?: AudioEffectType) => {
      const context = audioCtxRef.current ?? ensureAudioContext();
      const effectNodes = effectNodesRef.current[trackId];

      if (!context || !effectNodes) {
        return;
      }

      const effectType =
        effectOverride ?? effectTypesRef.current[trackId] ?? "wah";
      const effectValue =
        value ??
        effectValuesRef.current[trackId] ??
        getDefaultEffectValue(effectType);

      if (effectType === 'lead-harmonizer') void effectNodes.prepareLead?.().catch(() => {});
      applyAudioEffect({
        context,
        nodes: effectNodes,
        effect: effectType,
        value: effectValue, music: musicRef.current, pitch: pitchRef.current, settings: effectSettingsRef.current[trackId], tempo: tempoRef.current,
      });
      void engine.current?.refreshHarmony().catch(() => playbackErrorRef.current?.('Could not start harmony. Reload the player to retry.'));
    },
    [ensureAudioContext]
  );

  const currentPlaybackTime = useCallback(() => {
    return isPlaying && engine.current ? engine.current.position : startOffsetRef.current;
  }, [isPlaying]);

  const currentPresentationTime = useCallback(() => {
    const context = audioCtxRef.current;
    return isPlaying && engine.current && context
      ? engine.current.positionAt(outputContextTime(context) - (masterAudio.current?.latencySeconds ?? 0))
      : startOffsetRef.current;
  }, [isPlaying]);

  const disposeStemNodes = useCallback(() => {
    Object.values(gainNodesRef.current).forEach(node => node.disconnect());
    Object.values(effectNodesRef.current).forEach(disposeAudioEffects);
    Object.values(analysisBranchesRef.current).forEach(branch => branch.dispose());
    gainNodesRef.current = {}; effectNodesRef.current = {};
    analysisBranchesRef.current = {};
  }, []);

  const createRecordingEvent = useCallback(
    (
      type: RecordingEventType,
      payload?: RecordingEventPayload,
      trackTimeSeconds = currentPlaybackTime()
    ): RecordingEvent => ({
      type,
      trackTimeSeconds: roundTrackTime(trackTimeSeconds),
      ...(payload === undefined ? {} : { payload }),
    }),
    [currentPlaybackTime]
  );

  const emitRecordingEvent = useCallback(
    (
      type: RecordingEventType,
      payload?: RecordingEventPayload,
      trackTimeSeconds?: number
    ) => {
      if (!isRecordingRef.current) {
        return;
      }

      onRecordingEventRef.current?.(
        createRecordingEvent(type, payload, trackTimeSeconds)
      );
    },
    [createRecordingEvent]
  );

  const queueDebouncedRecordingEvent = useCallback((_key: string, event: RecordingEvent) => {
    if (isRecordingRef.current) onRecordingEventRef.current?.(event);
  }, []);

  const cancelDebouncedRecordingEvent = useCallback((key: string) => {
    const existing = debouncedRecordingEventsRef.current.get(key);

    if (!existing) {
      return;
    }

    window.clearTimeout(existing.timeoutId);
    debouncedRecordingEventsRef.current.delete(key);
  }, []);

  const flushDebouncedRecordingEvents = useCallback(() => {
    for (const { timeoutId, event } of debouncedRecordingEventsRef.current.values()) {
      window.clearTimeout(timeoutId);

      if (isRecordingRef.current) {
        onRecordingEventRef.current?.(event);
      }
    }

    debouncedRecordingEventsRef.current.clear();
  }, []);

  const getStemRecordingPayload = useCallback(
    (trackId: string) => {
      const track = trackLookup[trackId];

      return {
        stemName: track?.name ?? "Unknown stem",
        stemKind: track?.isInput ? "input" : "output",
      };
    },
    [trackLookup]
  );

  useEffect(() => {
    onRegisterRecordingFlush?.(flushDebouncedRecordingEvents);

    return () => onRegisterRecordingFlush?.(null);
  }, [flushDebouncedRecordingEvents, onRegisterRecordingFlush]);

  const snapshot = useCallback((preferences = false): MixerSnapshot => ({
    tempo: tempoRef.current, pitch: pitchRef.current, music: musicRef.current,
    visualizer: visualizerType,
    stems: tracks.map(track => {
      const effect = effectTypesRef.current[track.id] ?? 'wah';
      // Record the dry interval during a cold scan, but remember the user's slider.
      const pending = !preferences && effect === 'lead-harmonizer' && !effectNodesRef.current[track.id]?.leadReady;
      return {
        name: track.name, input: track.isInput, volume: volumesRef.current[track.id] ?? 1,
        locked: trackLockStatesRef.current[track.id] ?? false,
        mute: trackMuteStatesRef.current[track.id] ?? false, deafen: trackDeafenStatesRef.current[track.id] ?? false,
        effect, value: pending ? .5 : effectValuesRef.current[track.id] ?? getDefaultEffectValue(effect),
        effectSettings: {...(effectSettingsRef.current[track.id] ?? defaultEffectSettings)},
      };
    }),
    spotlight: spotlightState,
  }), [tracks,visualizerType,spotlightState]);
  const snapshotRef = useRef(snapshot);
  useLayoutEffect(() => { snapshotRef.current = snapshot; }, [snapshot]);

  useEffect(() => {

    return () => {
      flushDebouncedRecordingEvents();

      if (drawAnimationFrameRef.current !== null) {
        cancelAnimationFrame(drawAnimationFrameRef.current);
      }

      if (timeAnimationFrameRef.current !== null) {
        cancelAnimationFrame(timeAnimationFrameRef.current);
      }

      stopAllSources();
      engine.current?.dispose(); engine.current = null;
      buffersRef.current = {};
      disposeStemNodes();
      masterAudio.current?.dispose(); masterAudio.current = null;
      masterGain.current?.disconnect(); masterGain.current = null;
      audioCtxRef.current?.close().catch((error) => {
        console.error("Failed to close audio context", error);
      });
      audioCtxRef.current = null;
    };
  }, [flushDebouncedRecordingEvents, stopAllSources, disposeStemNodes]);

  useEffect(() => {
    flushDebouncedRecordingEvents();

    musicRef.current = captureMusic ?? fallbackMusic;
    fromRecording.current = false;
    const initialVolumes: Record<string, number> = {};
    const initialMuteStates: Record<string, boolean> = {};
    const initialDeafenStates: Record<string, boolean> = {};
    const initialLockStates: Record<string, boolean> = {};
    const initialEffectValues: Record<string, number> = {};
    const initialEffectSettings: Record<string,EffectSettings> = {};
    const initialEffectTypes: Record<string, AudioEffectType> = {};

    const inherited = settingsForTracks(inheritedSettings.current, tracks);
    for (const [index, track] of tracks.entries()) {
      const stem = inherited.stems[index];
      initialVolumes[track.id] = stem.volume;
      initialMuteStates[track.id] = stem.mute;
      initialDeafenStates[track.id] = stem.deafen;
      initialLockStates[track.id] = stem.locked ?? false;
      initialEffectValues[track.id] = stem.value;
      initialEffectSettings[track.id] = {...(stem.effectSettings ?? defaultEffectSettings)};
      initialEffectTypes[track.id] = stem.effect as AudioEffectType;
    }

    volumesRef.current = initialVolumes;
    trackMuteStatesRef.current = initialMuteStates;
    trackDeafenStatesRef.current = initialDeafenStates;
    trackLockStatesRef.current = initialLockStates;
    setTrackLockStates(initialLockStates);
    effectValuesRef.current = initialEffectValues;
    effectSettingsRef.current=initialEffectSettings;setEffectSettings(initialEffectSettings);
    effectTypesRef.current = initialEffectTypes;

    setVolumes(initialVolumes);
    setEffectValues(initialEffectValues);
    setEffectTypes(initialEffectTypes);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    setReadyTrackIds([]);
    setEngineReady(false);
    tempoRef.current = inherited.tempo ?? 1; pitchRef.current = inherited.pitch ?? 0;
    setTempo(tempoRef.current); setPitch(pitchRef.current);
    setSpotlightState(inherited.spotlight as SpotlightState | null);
    setRequestedVisualizer(inherited.visualizer as VisualizerType);
    setTrackMuteStates(initialMuteStates);
    setTrackDeafenStates(initialDeafenStates);
    setAmplitudeEnvelopes({});
    setAmplitudeMaximums({});
    seekPointerIdRef.current = null;
    pendingSeekRef.current = null;
    startOffsetRef.current = 0;
    startAtCtxTimeRef.current = 0;
    pausedAtPerformanceTimeRef.current = null;
    stopAllSources();
    engine.current?.dispose(); engine.current = null;
    buffersRef.current = {};
    disposeStemNodes();

    const tracksSnapshot = tracks;

    return () => {
      tracksSnapshot.forEach((track) => {
        URL.revokeObjectURL(track.url);
      });
    };
  }, [flushDebouncedRecordingEvents, stopAllSources, disposeStemNodes, tracks, captureMusic]);

  useEffect(() => {
    const activeIds = new Set(tracks.map((track) => track.id));

    Object.entries(gainNodesRef.current).forEach(([id, gainNode]) => {
      if (!activeIds.has(id)) {
        gainNode.disconnect();
        delete gainNodesRef.current[id];
      }
    });

    Object.entries(effectNodesRef.current).forEach(([id, effectNodes]) => {
      if (!activeIds.has(id)) {
        disposeAudioEffects(effectNodes);
        delete effectNodesRef.current[id];
      }
    });

    Object.entries(analysisBranchesRef.current).forEach(([id, branch]) => {
      if (!activeIds.has(id)) {
        branch.dispose();
        delete analysisBranchesRef.current[id];
      }
    });

    Object.keys(buffersRef.current).forEach((id) => {
      if (!activeIds.has(id)) {
        delete buffersRef.current[id];
      }
    });
  }, [tracks]);

  useEffect(() => {
    let isCancelled = false;
    const analysis = new AbortController();
    const pitchClient = new PitchTimelineClient(() => { visualRevision.current++; });
    pitchTimelines.current = pitchClient;
    const context = ensureAudioContext();
    const activeTrackIds = new Set(tracks.map((track) => track.id));

    const yieldToPlayer = sceneTravel?.bridging ? playbackBudget(() => isCancelled) : undefined;
    const analyzeTrack = async (track: Track) => {
      try {
        const audioBuffer = await context.decodeAudioData(await track.blob.arrayBuffer());
        if (isCancelled) return;
        const envelope = await prepareStem(audioBuffer, record.playbackGain, yieldToPlayer);
        if (isCancelled || !activeTrackIds.has(track.id)) {
          return;
        }

        await prepareAudioEffects(context);
        if (isCancelled) return;
        buffersRef.current[track.id] = audioBuffer;
        const gain = context.createGain();
        const effectNodes = createEffectNodes(context,true);
        effectNodes.node.onprocessorerror = () => playbackErrorRef.current?.('Audio effects stopped. Reload the player to retry.');
        let preparing: Promise<void> | undefined;
        const status = (message: string) => {
          if (!isCancelled) setLeadStatus(old => ({...old, [track.id]: message}));
        };
        effectNodes.prepareLead = () => {
          if (preparing) return preparing;
          status('Finding melody…');
          preparing = melodyForStem(record.md5, track.blob, audioBuffer, analysis.signal).then(map => {
            if (isCancelled) return;
            effectNodes.node.port.postMessage(map, [map.buffer]);
            effectNodes.leadReady = true;
            status('');
          }).catch(error => {
            preparing = undefined;
            status('Melody unavailable. Reselect to retry.');
            throw error;
          });
          return preparing;
        };
        const visuals = createVisualBranch(gain, masterAudio.current!.latencySeconds);
        connectStemEffects(gain, effectNodes, masterAudio.current!.input);

        gainNodesRef.current[track.id] = gain;
        effectNodesRef.current[track.id] = effectNodes;
        analysisBranchesRef.current[track.id] = visuals;
        applyStemLevels(track.id, true);
        const startingEffect =
          effectTypesRef.current[track.id] ?? ("wah" as AudioEffectType);
        const startingValue =
          effectValuesRef.current[track.id] ??
          getDefaultEffectValue(startingEffect);

        applyEffectValue(track.id, startingValue, startingEffect);

        if (isCancelled || !activeTrackIds.has(track.id)) {
          return;
        }

        setEffectValues((previous) => ({
          ...previous,
          [track.id]:
            previous[track.id] ?? getDefaultEffectValue(startingEffect),
        }));
        setEffectTypes((previous) => ({
          ...previous,
          [track.id]: previous[track.id] ?? startingEffect,
        }));

        if (isCancelled || !activeTrackIds.has(track.id)) {
          return;
        }

        setDuration((previous) => {
          const maxDuration = Math.max(previous, audioBuffer.duration);
          return Number.isFinite(maxDuration) ? maxDuration : 0;
        });

        calibrateVisuals(visuals.analyser, envelope);
        const peak = envelope.reduce((max, value) => Math.max(max, value), 0);
        setAmplitudeMaximums((previous) => ({
          ...previous,
          [track.id]: peak > 0 ? peak : 1,
        }));
        setAmplitudeEnvelopes((previous) => ({
          ...previous,
          [track.id]: envelope,
        }));
        if (!track.isInput) pitchClient.add(track.id, audioBuffer, stemRole(track.name, false));
        setReadyTrackIds((previous) => {
          if (previous.includes(track.id)) {
            return previous;
          }

          return [...previous, track.id];
        });
      } catch (error) {
        if (isCancelled) return;
        playbackErrorRef.current?.(`Could not load ${track.name}. Playing the Spotify capture instead.`);
        console.error("Failed to analyze track envelope", track.name, error);
      }
    };

    void (async () => {
      await Promise.all(tracks.map(analyzeTrack));
      if (isCancelled || !tracks.length || tracks.some(track => !buffersRef.current[track.id])) return;
      try {
        const next = await TempoEngine.create(context, tracks.map(t => buffersRef.current[t.id]), tracks.map(t => analysisBranchesRef.current[t.id].input), message => {
          setTransportError(message); setIsPlaying(false); playbackErrorRef.current?.(message);
        }, () => playbackEnded.current(), masterAudio.current!.latencySeconds, yieldToPlayer);
        if (isCancelled) { next.dispose(); return; }
        next.bindEffects(tracks.map(t => effectNodesRef.current[t.id]));
        engine.current = next; next.set(tempoRef.current, pitchRef.current); setEngineReady(true);
        const duration = buffersRef.current[tracks[0].id]?.duration ?? 0;
        if (!captureMusic || (!captureMusic.keyChanges && duration >= minModulationDuration)) {
          void musicForBuffers(record.md5, tracks, buffersRef.current).then(estimate => {
            if (isCancelled || fromRecording.current) return;
            // Updating an older capture's keys mustn't change its delay tempo.
            musicRef.current = captureMusic ? { ...estimate, bpm: captureMusic.bpm } : estimate;
            for (const track of tracks) applyEffectValue(track.id);
            // A fast recording start may have captured the default before this scan finished.
            if (isRecordingRef.current) onRecordingEventRef.current?.({
              type: 'mixer_snapshot',
              trackTimeSeconds: next.position,
              payload: { snapshot: snapshotRef.current() },
            });
          }).catch(error => console.warn('Could not estimate tempo and key', error));
        }
      } catch (reason) { if (!isCancelled) setTransportError(`Could not prepare tempo processing: ${String(reason)}`); }
    })();

    return () => {
      isCancelled = true;
      analysis.abort();
      pitchClient.dispose();
      if (pitchTimelines.current === pitchClient) pitchTimelines.current = null;
    };
  }, [
    applyEffectValue,
    ensureAudioContext,
    applyStemLevels,
    record.md5,
    record.playbackGain,
    sceneTravel,
    captureMusic,
    tracks,
  ]);

  useEffect(() => {
    tracks.forEach((track) => {
      applyStemLevels(track.id);
    });
  }, [applyStemLevels, tracks, volumes, trackMuteStates, trackDeafenStates]);

  useEffect(() => {
    const canvases = visualCanvases();
    const resize = () => {
      // Changing canvas.width clears its pixels. Wait until a complete frame
      // can replace the old scene, including when toggling full screen.
      for (const canvas of canvases) {
        if (canvas === combinedCanvas.current) combinedNeedsResize.current = true;
        else resizeVisualizer(canvas);
      }
      visualRevision.current++;
    };
    const observer = new ResizeObserver(resize);
    canvases.forEach(canvas => observer.observe(canvas));
    resize(); window.addEventListener('resize', resize);
    return () => { observer.disconnect(); window.removeEventListener('resize', resize); };
  }, [spotlightTrackId, tracks, visualizerType, visualCanvases, lyricsVisible]);

  useEffect(() => {
    const canvases = visualCanvases();
    canvases.forEach(canvas => { resetVisualizerState(canvas); resetSpectrogram(canvas); resetCombinedVisualizer(canvas); });
    return () => canvases.forEach(canvas => { resetVisualizerState(canvas); resetSpectrogram(canvas); resetCombinedVisualizer(canvas); });
  }, [tracks, visualizerType, visualCanvases]);

  const plateArtwork = useRef<PlateArtwork | undefined>(undefined);
  const artworkSrc = typeof trackMetadata?.trackArtworkSrc === 'string' ? trackMetadata.trackArtworkSrc : '';
  const cover = record.artwork ?? artworkSrc;
  useEffect(() => {
    plateArtwork.current = undefined;
    visualRevision.current++;
  }, [cover]);

  useEffect(() => {
    if (visualizerType !== 'resonance-plate' || !cover || plateArtwork.current) return;
    const controller = new AbortController();
    const src = typeof cover === 'string' ? cover : URL.createObjectURL(cover);
    void loadPlateArtwork(src, controller.signal).then(field => {
      if (controller.signal.aborted || !field) return;
      plateArtwork.current = field;
      visualRevision.current++;
    });
    return () => {
      controller.abort();
      if (typeof cover !== 'string') URL.revokeObjectURL(src);
    };
  }, [cover, visualizerType]);

  useEffect(() => {
    const taps = new Map<string, StereoTap>();
    const canvases = visualCanvases();
    if (visualizerType === 'choreo') sceneTravel?.clear();
    const visible = new Set(canvases.filter(canvasVisible));
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const canvas = entry.target as HTMLCanvasElement;
        if (entry.isIntersecting) {
          if (!visible.has(canvas)) { resetVisualizerState(canvas); resetSpectrogram(canvas); resetCombinedVisualizer(canvas); }
          visible.add(canvas);
        }
        else visible.delete(canvas);
      });
      visualRevision.current++;
    });
    canvases.forEach(canvas => observer.observe(canvas));
    const visibilityChanged = () => {
      if (!document.hidden) { canvases.forEach(canvas => { resetVisualizerState(canvas); resetSpectrogram(canvas); resetCombinedVisualizer(canvas); }); visualRevision.current++; }
    };
    document.addEventListener('visibilitychange', visibilityChanged);
    let revision = -1, settleUntil = performance.now() + 1500, lastPosition = -1;
    const draw = (now: number) => {
      drawAnimationFrameRef.current = requestAnimationFrame(draw);
      if (document.hidden) return;
      const playbackTime = currentPresentationTime();
      if (visualRevision.current !== revision || playbackTime !== lastPosition) {
        revision = visualRevision.current; lastPosition = playbackTime; settleUntil = now + 1500;
      }
      if (!isPlaying && now > settleUntil) return;
      const canDraw = (canvas: HTMLCanvasElement) => visible.has(canvas) && canvas.checkVisibility();
      pitchTimelines.current?.setTime(playbackTime);
      const drawTrack = (track: Track, canvas: HTMLCanvasElement, analyser: AnalyserNode, type: VisualizerType) =>
        drawVisualizer({ analyser, canvas, visualizerType: type, amplitudeEnvelope: amplitudeEnvelopes[track.id],
          amplitudeMaximum: amplitudeMaximums[track.id], pitchTimeline: pitchTimelines.current?.get(track.id),
          pitchSemitones: pitchRef.current, sampleRate: audioCtxRef.current?.sampleRate ?? 44100,
          currentTime: playbackTime, duration: duration || 0, isPlaying, muted: !analysisBranchesRef.current[track.id].enabled });
      // The vocal guide shares the presentation clock, even when the scene
      // uses playlist travel time or the selected signal is on another stem.
      if (lyricsVisible && vocal && vocalPitch.current && canDraw(vocalPitch.current)) {
        const analyser = analysisBranchesRef.current[vocal.id]?.analyser;
        if (analyser) drawTrack(vocal, vocalPitch.current, analyser, 'pitch-ribbon');
      }
      if (isCombinedVisualizer(visualizerType)) {
        const canvas = combinedCanvas.current;
        if (!canvas || !canDraw(canvas)) return;
        if (!sceneImageReady(visualizerType)) { settleUntil = now + 1500; return; }
        // Scores follow the original recording, never the playlist travel clock.
        const sceneTime = visualizerType === 'choreo' ? playbackTime + captureOffset : sceneTravel
          ? sceneTravel.frame(visualizerType, canvas, playbackTime, isPlaying, now, tempoRef.current)
          : playbackTime;
        if(sceneTime===null){settleUntil=now+1500;return;}
        if (combinedNeedsResize.current) {
          resizeVisualizer(canvas);
          combinedNeedsResize.current = false;
        }
        drawCombinedVisualizer(visualizerType, canvas, tracks.flatMap(track => {
          const branch = analysisBranchesRef.current[track.id];
          if (!branch) return [];
          const recoverBass = (visualizerType === 'ink-tank' || visualizerType === 'stem-orbit') &&
            stemRole(track.name, track.isInput) === 'bass';
          const stereoRms = recoverBass || visualizerType === 'choreo'
            ? stereoEnvelopeAt(amplitudeEnvelopes[track.id], playbackTime) : 0;
          return [{name: track.name, input: track.isInput, analyser: branch.analyser, audible: branch.enabled, stereoRms}];
        }), sceneTime, isPlaying, plateArtwork.current, choreo?.score, skinId);
        return;
      }
      for (const track of tracks) {
        const analyser = analysisBranchesRef.current[track.id]?.analyser, canvas = canvasRefs.current[track.id];
        if (!analyser || !canvas || !canDraw(canvas)) {
          taps.get(track.id)?.dispose(); taps.delete(track.id); continue;
        }
        if (visualizerType === 'spectrogram') drawSpectrogram(canvas, analyser, playbackTime, isPlaying);
        else if (visualizerType === 'stereo-bloom') {
          let tap = taps.get(track.id);
          if (!tap) { tap = createStereoTap(analyser); taps.set(track.id, tap); }
          drawStereoBloom(canvas, tap);
        } else drawTrack(track, canvas, analyser, visualizerType);
      }
    };
    drawAnimationFrameRef.current = requestAnimationFrame(draw);
    return () => {
      if (drawAnimationFrameRef.current !== null) cancelAnimationFrame(drawAnimationFrameRef.current);
      observer.disconnect(); document.removeEventListener("visibilitychange", visibilityChanged); taps.forEach(tap => tap.dispose());
    };
  }, [amplitudeEnvelopes, amplitudeMaximums, currentPresentationTime, duration, isPlaying, tracks, visualizerType, sceneTravel, visualCanvases, captureOffset, choreo, skinId, lyricsVisible, vocal]);

  useLayoutEffect(() => {
    playbackEnded.current = () => {
      if (hasHandledPlaybackEndRef.current) return;
      hasHandledPlaybackEndRef.current = true;
      stopAllSources();
      const position = hasNextTrack && onTrackEnd ? 0 : duration;
      startOffsetRef.current = position;
      setCurrentTime(position);
      setIsPlaying(false);
      if (hasNextTrack && onTrackEnd) onTrackEnd();
    };
    return () => { playbackEnded.current = () => {}; };
  }, [duration, hasNextTrack, onTrackEnd, stopAllSources]);

  useEffect(() => {
    const updateTime = () => {
      const playbackTime = currentPresentationTime();
      if (seekPointerIdRef.current !== null) {
        const pendingTime = pendingSeekRef.current;

        if (pendingTime !== null) {
          setCurrentTime(Math.min(duration || pendingTime, pendingTime));
        }
      } else {
        setCurrentTime(Math.min(duration || playbackTime, playbackTime));
      }

      timeAnimationFrameRef.current = requestAnimationFrame(updateTime);
    };

    timeAnimationFrameRef.current = requestAnimationFrame(updateTime);

    return () => {
      if (timeAnimationFrameRef.current !== null) {
        cancelAnimationFrame(timeAnimationFrameRef.current);
      }
    };
  }, [
    currentPresentationTime,
    duration,
  ]);

  const handleHarmonicAnalyze = useCallback(async (force = false) => {
    const [audioBuffer, bass] = harmonyTracks.map(track => buffersRef.current[track.id]);
    if (!audioBuffer || (harmonyTracks.length === 2 && !bass)) return;
    harmonicRun.current?.abort();
    const run = new AbortController(); harmonicRun.current = run;
    const current = () => harmonicRun.current === run && !run.signal.aborted;
    setIsHarmonicAnalysisRunning(true);
    setChordStatus("Checking harmony...");
    const showTimeline = (timeline: ChordSnapshot[]) => {
      setChordTimeline(timeline);
      setChordStatus(timeline.some(frame => frame.chord !== "Unclear") ? "" : "No clear chords detected");
    };
    try {
      if (!force) {
        try {
          const cached = await getCachedChordTimeline(record.md5);
          if (!current()) return;
          if (cached?.analyzerVersion === CHORD_ANALYZER_VERSION) {
            showTimeline(cached.timeline); return;
          }
        } catch (error) { console.warn("Failed to load cached harmony", error); }
      }
      if (!current()) return;
      const timeline = await analyzeChordTimeline(audioBuffer, {
        bass,
        signal: run.signal,
        onProgress: fraction => { if (current()) setChordStatus(`Analyzing harmony… ${Math.round(fraction * 100)}%`); },
      });
      if (!current()) return;
      showTimeline(timeline);
      try { await cacheChordTimeline(record.md5, timeline, CHORD_ANALYZER_VERSION); }
      catch (error) { console.warn("Failed to cache harmony", error); }
    } catch (error) {
      if (harmonicRun.current !== run) return;
      if (!force && run.signal.aborted) setShowChords(false);
      if (run.signal.aborted) setChordStatus(force ? "" : "Scan canceled");
      else { console.error("Harmony scan failed", error); setChordStatus("Unable to analyze harmony. Try again."); }
    } finally {
      if (harmonicRun.current === run) { harmonicRun.current = null; setIsHarmonicAnalysisRunning(false); }
    }
  }, [harmonyTracks, record.md5]);

  const schedulePlayback = useCallback(
    async (offsetSeconds: number) => {
      if (!tracks.length) {
        return;
      }

      const readyTracks = tracks.filter(
        (track) =>
          buffersRef.current[track.id] && gainNodesRef.current[track.id]
      );

      if (!readyTracks.length) {
        return;
      }

      const context = ensureAudioContext();
      const epoch = playbackEpoch.current;
      await context.resume();
      if (epoch !== playbackEpoch.current) return;
      if (context.state !== 'running') { setTransportError('Click Play to enable sound.'); return; }
      setTransportError('');
      if (!engine.current) throw new Error('Audio processor is still loading.');
      engine.current.set(tempoRef.current, pitchRef.current);
      await engine.current.start(offsetSeconds);
      if (epoch !== playbackEpoch.current) return;
      startOffsetRef.current = offsetSeconds;
      hasHandledPlaybackEndRef.current = false;
      setIsPlaying(true);
    },
    [ensureAudioContext, tracks]
  );

  const commitSeek = useCallback(
    async (targetTime: number) => {
      visualCanvases().forEach(canvas => { resetVisualizerState(canvas); resetSpectrogram(canvas); });
      sceneTravel?.clear();
      if (combinedCanvas.current) resetCombinedVisualizer(combinedCanvas.current);
      visualRevision.current++;
      const clampedTime = Math.max(0, Math.min(targetTime, duration || 0));

      if (isPlaying) {
        stopAllSources();
        startOffsetRef.current = clampedTime;
        await schedulePlayback(clampedTime);
      } else {
        startOffsetRef.current = clampedTime;
        setCurrentTime(clampedTime);
      }
    },
    [duration, isPlaying, schedulePlayback, stopAllSources, sceneTravel, visualCanvases]
  );

  const handleSeekChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const newTime = Number(event.target.value);
    setCurrentTime(newTime);
    if (seekPointerIdRef.current !== null) {
      pendingSeekRef.current = newTime;
    } else {
      void commitSeek(newTime);
      emitRecordingEvent(
        "seek_commit",
        { targetSeconds: roundTrackTime(newTime), source: "slider" },
        newTime
      );
    }
  };

  const handleSeekStart = (event: PointerEvent<HTMLInputElement>) => {
    if (event.button !== 0 || !event.isPrimary || seekPointerIdRef.current !== null) return;
    pendingSeekRef.current = null;
    seekPointerIdRef.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const finishSeek = useCallback(() => {
    // Release, capture loss and blur can all finish the same gesture.
    if (seekPointerIdRef.current === null) return;
    seekPointerIdRef.current = null;
    const pending = pendingSeekRef.current;
    pendingSeekRef.current = null;

    if (pending !== null) {
      void commitSeek(pending);
      emitRecordingEvent(
        "seek_commit",
        { targetSeconds: roundTrackTime(pending), source: "slider" },
        pending
      );
    }
  }, [commitSeek, emitRecordingEvent]);

  const handleSeekEnd = (event: PointerEvent<HTMLInputElement>) => {
    if (event.pointerId === seekPointerIdRef.current) finishSeek();
  };

  useEffect(() => {
    window.addEventListener("blur", finishSeek);
    return () => window.removeEventListener("blur", finishSeek);
  }, [finishSeek]);

  const seekVisual = useCallback((seconds: number) => {
    if (!duration || replaying) return;
    const target = Math.max(0, Math.min(duration, seconds));
    void commitSeek(target);
    emitRecordingEvent('seek_commit', { targetSeconds: roundTrackTime(target), source: 'canvas' }, target);
  }, [commitSeek, duration, emitRecordingEvent, replaying]);

  const handleCanvasSeek = useCallback(
    (event: PointerEvent<HTMLCanvasElement>) => {
      if (
        event.currentTarget !== vocalPitch.current &&
        visualizerType !== "time-ribbon" &&
        visualizerType !== "super-time-ribbon" &&
        visualizerType !== "pitch-ribbon"
      ) {
        return;
      }

      if (!duration) {
        return;
      }

      const targetTime = ribbonSeekTime(event.currentTarget, event.clientX, duration);
      if (targetTime !== null) seekVisual(targetTime);
    },
    [duration, seekVisual, visualizerType]
  );

  const pausePlayback = useCallback(() => {
    const context = audioCtxRef.current;

    if (!context) {
      setIsPlaying(false);
      return startOffsetRef.current;
    }

    startOffsetRef.current = engine.current?.pause() ?? startOffsetRef.current;
    stopAllSources();
    setIsPlaying(false);
    return startOffsetRef.current;
  }, [stopAllSources]);

  const handlePlayPause = useCallback(async () => {
    if (!tracks.length) {
      return;
    }

    if (isPlaying) {
      const pausedAt = pausePlayback();
      pausedAtPerformanceTimeRef.current = performance.now();
      emitRecordingEvent("transport_pause", undefined, pausedAt);
      return;
    }

    const playPayload = pausedAtPerformanceTimeRef.current
      ? {
        durationSeconds: roundDuration(
          (performance.now() - pausedAtPerformanceTimeRef.current) / 1000
        ),
      }
      : undefined;
    pausedAtPerformanceTimeRef.current = null;
    await schedulePlayback(startOffsetRef.current);
    emitRecordingEvent("transport_play", playPayload);
  }, [
    emitRecordingEvent,
    isPlaying,
    pausePlayback,
    schedulePlayback,
    tracks.length,
  ]);

  useSpacePlayback(() => { if (!replaying) void handlePlayPause(); }, keyboardPlayback);

  const selectVisualizerType = useCallback(
    (nextVisualizerType: VisualizerType | undefined) => {
      if (!nextVisualizerType || nextVisualizerType === visualizerType) {
        return;
      }

      emitRecordingEvent("visualizer_change", {
        previous: visualizerType,
        next: nextVisualizerType,
      });
      if (isCombinedVisualizer(nextVisualizerType)) setSpotlightState(null);
      else if(combinedVisualizerExpanded)onCombinedVisualizerExpandedChange(false);
      setRequestedVisualizer(nextVisualizerType);
    },
    [emitRecordingEvent, visualizerType,combinedVisualizerExpanded,onCombinedVisualizerExpandedChange]
  );

  const stepVisualizer = useCallback((step: number) => {
    const options = watching
      ? availableVisualizers.filter(option=>isCombinedVisualizer(option.value)) : availableVisualizers;
    const index = options.findIndex(option=>option.value===visualizerType);
    selectVisualizerType(options[index<0 ? 0 : (index+step+options.length)%options.length].value);
  }, [watching, selectVisualizerType, visualizerType, availableVisualizers]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (replaying) return;
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey ||
          (target instanceof Element && !target.closest('.scene-nav,.watch-controls') &&
            target.closest('input,textarea,select,button,a,[contenteditable="true"],[role="slider"]'))) return;
      if (event.repeat) return;
      const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      stepVisualizer(step);
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [stepVisualizer,replaying]);

  const handleVolumeChange = (trackId: string, sliderPosition: number) => {
    const previous = volumesRef.current;
    const next = changeStemVolume(previous, trackLockStatesRef.current, tracks.map(track => track.id), trackId, sliderPosition);
    const changed = tracks.filter(track => (next[track.id] ?? 1) !== (previous[track.id] ?? 1));
    if (!changed.length) return;
    // Advance the source of truth before the next input event or recording snapshot.
    volumesRef.current = next;
    setVolumes(next);
    for (const track of changed) applyStemLevels(track.id);
    emitRecordingEvent('mixer_snapshot', {snapshot:snapshot()});
  };

  const handleVolumeReset = (trackId: string) => handleVolumeChange(trackId, 1);

  const enableEditedEffect = (trackId: string) => {
    const settings = effectSettingsRef.current[trackId];
    // Old recordings/settings can contain bypass. Keep their playback intact,
    // but editing the effect must work without a separate enable button.
    if (!settings?.bypass) return;
    effectSettingsRef.current = { ...effectSettingsRef.current, [trackId]: { ...settings, bypass: false } };
    setEffectSettings(effectSettingsRef.current);
  };

  const handleEffectValueChange = (trackId: string, value: number) => {
    enableEditedEffect(trackId);
    const clamped = Math.min(1, Math.max(0, value));

    effectValuesRef.current[trackId]=clamped;
    setEffectValues((previous) => ({ ...previous, [trackId]: clamped }));
    applyEffectValue(trackId, clamped);
    queueDebouncedRecordingEvent(
      `effect-value:${trackId}`,
      createRecordingEvent("effect_value_change", {
        ...getStemRecordingPayload(trackId),
        value: clamped,
      })
    );
  };

  const handleEffectTypeChange = (
    trackId: string,
    effectType: AudioEffectType
  ) => {
    enableEditedEffect(trackId);
    cancelDebouncedRecordingEvent(`effect-value:${trackId}`);
    const previous = effectTypesRef.current[trackId];
    const defaultValue = isHarmonizer(previous) && isHarmonizer(effectType)
      ? effectValuesRef.current[trackId] ?? .5 : getDefaultEffectValue(effectType);
    effectValuesRef.current[trackId] = defaultValue;
    setEffectValues((previous) => ({ ...previous, [trackId]: defaultValue }));
    effectTypesRef.current[trackId]=effectType;
    setEffectTypes((previous) => ({ ...previous, [trackId]: effectType }));
    applyEffectValue(trackId, defaultValue, effectType);
    emitRecordingEvent("effect_type_change", {
      ...getStemRecordingPayload(trackId),
      effectType,
    });
  };

  const handleEffectReset = (trackId: string) => {
    enableEditedEffect(trackId);
    cancelDebouncedRecordingEvent(`effect-value:${trackId}`);
    const defaultValue = getDefaultEffectValue(
      effectTypesRef.current[trackId] ?? "wah"
    );
    effectValuesRef.current[trackId] = defaultValue;
    setEffectValues((previous) => ({
      ...previous,
      [trackId]: defaultValue,
    }));
    applyEffectValue(trackId, defaultValue);
    emitRecordingEvent("effect_reset", getStemRecordingPayload(trackId));
  };

  const toggleTrackSpotlight = useCallback((track: Track) => {
    const nextState: SpotlightState | null = spotlightTrackId === track.id ? null : {
      intent: track.isInput ? {kind: "input"} : {kind: "output", name: track.name},
      level: "track",
    };
    setSpotlightState(nextState);
    emitRecordingEvent("spotlight_toggle", nextState);
  }, [emitRecordingEvent, spotlightTrackId]);

  const toggleTrackMute = (trackId: string, exclusive: boolean) => {
    const next = toggleStemFlag(trackMuteStatesRef.current, tracks, trackId, exclusive);
    trackMuteStatesRef.current = next;
    setTrackMuteStates(next);
    if (exclusive) emitRecordingEvent('mixer_snapshot', {snapshot:snapshot()});
    else emitRecordingEvent("mute_toggle", {
      ...getStemRecordingPayload(trackId),
      value: next[trackId],
    });
  };

  const toggleTrackLock = (trackId: string, exclusive: boolean) => {
    const next = toggleStemFlag(trackLockStatesRef.current, tracks, trackId, exclusive);
    trackLockStatesRef.current = next;
    setTrackLockStates(next);
    emitRecordingEvent('mixer_snapshot', {snapshot:snapshot()});
  };

  const areTracksReady =
    engineReady && tracks.length > 0 && readyTrackIds.length === tracks.length;
  const previousTrack = () => {
    flushDebouncedRecordingEvents();
    onPreviousTrack?.();
  };
  const nextTrack = () => {
    flushDebouncedRecordingEvents();
    onNextTrack?.();
  };
  useMediaPlayback({
    enabled: mediaPlayback && areTracksReady && !replaying,
    title: playerTitle, artist, playing: isPlaying, duration, position: currentTime, tempo,
    toggle: () => void handlePlayPause().catch(error => setTransportError(String(error))),
    previous: hasPreviousTrack && onPreviousTrack ? previousTrack : undefined,
    next: hasNextTrack && onNextTrack ? nextTrack : undefined,
    seek: seconds => {
      const target = Math.max(0, Math.min(duration, seconds));
      void commitSeek(target).catch(error => setTransportError(String(error)));
      emitRecordingEvent("seek_commit", { targetSeconds: roundTrackTime(target), source: "media" }, target);
    },
  });

  useEffect(() => {
    const update = () => {
      const context = audioCtxRef.current, gain = masterGain.current;
      if (context && gain) {
        const volume = Math.max(0, Math.min(1, masterVolume));
        gain.gain.cancelScheduledValues(context.currentTime);
        if (volume === 0) gain.gain.setValueAtTime(0, context.currentTime);
        else gain.gain.setTargetAtTime(volume, context.currentTime, 0.005);
      }
    };
    update(); const timer = setInterval(update, 200); return () => clearInterval(timer);
  }, [masterVolume]);

  useEffect(() => {
    if (isRecording && areTracksReady) onRecordingEventRef.current?.({type:'mixer_snapshot',trackTimeSeconds:currentPlaybackTime(),payload:{snapshot:snapshot()}});
  }, [isRecording,areTracksReady,leadStatus,tempo,pitch,volumes,trackMuteStates,trackDeafenStates,trackLockStates,effectValues,effectTypes,effectSettings,visualizerType,spotlightState,snapshot,currentPlaybackTime]);

  useLayoutEffect(() => {
    if (areTracksReady && !replaying) onSettingsChange?.(snapshot(true));
  }, [areTracksReady, replaying, onSettingsChange, snapshot, tempo, pitch, volumes, trackMuteStates, trackDeafenStates, trackLockStates, effectValues, effectTypes, effectSettings]);

  useEffect(() => {
    const controller:MixerControl={
      trackId:record.md5,ready:areTracksReady,position:currentPlaybackTime,snapshot,playing:()=>isPlaying,
      togglePlayback:handlePlayPause,
      prepareLeads: async names => {
        for (const track of tracks) {
          if (names.has(track.name)) await effectNodesRef.current[track.id]?.prepareLead?.();
        }
      },
      play:async () => { stopAllSources(); await schedulePlayback(startOffsetRef.current); },
      pause:pausePlayback,
      seek:async position => {
        visualCanvases().forEach(canvas => { resetVisualizerState(canvas); resetSpectrogram(canvas); });
        sceneTravel?.clear();
        if (combinedCanvas.current) resetCombinedVisualizer(combinedCanvas.current);
        visualRevision.current++;
        const resume = isPlaying;
        stopAllSources();
        startOffsetRef.current = Math.max(0,Math.min(duration,position));
        setCurrentTime(startOffsetRef.current);
        if (resume) await schedulePlayback(startOffsetRef.current);
      },
      apply:value => {
        fromRecording.current = true;
        musicRef.current = value.music;
        applyTempoPitch(value.tempo ?? 1, value.pitch ?? 0);
        if (!supportsVisualizer(value.visualizer) || value.stems.length !== tracks.length) throw new Error('Recording requires an unsupported mixer layout.');
        const locks: Record<string,boolean> = {};
        const legacySolo = value.stems.some(stem => stem.deafen);
        const v: Record<string,number> = {}, m: Record<string,boolean> = {}, d: Record<string,boolean> = {}, e: Record<string,AudioEffectType> = {}, x: Record<string,number> = {}, options: Record<string,EffectSettings> = {};
        for (const track of tracks) {
          const stem = value.stems.find(stem => stem.name === track.name && stem.input === track.isInput);
          if (!stem || !isAudioEffect(stem.effect)) throw new Error('Recording requires a different stem or effect version.');
          locks[track.id]=stem.locked ?? false;
          v[track.id]=stem.volume; m[track.id]=stem.mute || (legacySolo && !stem.deafen); d[track.id]=false; e[track.id]=stem.effect as AudioEffectType; x[track.id]=stem.value;options[track.id]={...(stem.effectSettings ?? defaultEffectSettings)};
        }
        trackLockStatesRef.current=locks;setTrackLockStates(locks);
        effectSettingsRef.current=options;setEffectSettings(options);
        volumesRef.current=v; trackMuteStatesRef.current=m; trackDeafenStatesRef.current=d; effectTypesRef.current=e; effectValuesRef.current=x;
        setVolumes(v);setTrackMuteStates(m);setTrackDeafenStates(d);setEffectTypes(e);setEffectValues(x);
        setRequestedVisualizer(value.visualizer as VisualizerType);setSpotlightState(value.spotlight as SpotlightState | null);
        for (const track of tracks) {
          applyStemLevels(track.id);
          applyEffectValue(track.id,x[track.id],e[track.id]);
        }
      },
    };
    onControls?.(controller);
  }, [onControls,sceneTravel,visualCanvases,handlePlayPause,applyTempoPitch,record.md5,areTracksReady,currentPlaybackTime,snapshot,stopAllSources,schedulePlayback,pausePlayback,isPlaying,duration,tracks,applyEffectValue,applyStemLevels]);

  const recordingButtonDisabled = isRecording
    ? !onStopRecording
    : replaying || !areTracksReady || isPlaying || !onStartRecording;

  const handleRecordingButton = useCallback(async () => {
    if (isRecording) {
      flushDebouncedRecordingEvents();
      const stoppedAt = isPlaying ? pausePlayback() : currentPlaybackTime();
      pausedAtPerformanceTimeRef.current = null;
      await onStopRecording?.(
        createRecordingEvent("record_stop", undefined, stoppedAt)
      );
      return;
    }

    if (isPlaying || !areTracksReady || !onStartRecording) {
      return;
    }

    const startTime = currentPlaybackTime();
    const didStart = await onStartRecording({
      trackTimeSeconds: roundTrackTime(startTime),
      snapshot: snapshot(),
    });

    if (!didStart) {
      return;
    }

    pausedAtPerformanceTimeRef.current = null;
    isRecordingRef.current = true;
    await schedulePlayback(startOffsetRef.current);
    emitRecordingEvent('transport_play');
  }, [
    emitRecordingEvent,
    areTracksReady,
    snapshot,
    createRecordingEvent,
    currentPlaybackTime,
    flushDebouncedRecordingEvents,
    isPlaying,
    isRecording,
    onStartRecording,
    onStopRecording,
    pausePlayback,
    schedulePlayback,
  ]);

  useEffect(() => {
    if (!autoPlayOnReady) {
      hasAttemptedAutoPlayOnReadyRef.current = false;
      return;
    }

    if (
      hasAttemptedAutoPlayOnReadyRef.current ||
      isPlaying ||
      !areTracksReady
    ) {
      return;
    }

    hasAttemptedAutoPlayOnReadyRef.current = true;
    startOffsetRef.current = 0;
    setCurrentTime(0);

    const playWhenReady = async () => {
      try {
        await schedulePlayback(0);
        emitRecordingEvent('transport_play', undefined, 0);
      } catch (error) {
        playbackErrorRef.current?.(error instanceof Error ? error.message : 'Could not play next track.');
        console.error("Failed to auto-play next track", error);
      } finally {
        onAutoPlayOnReadyHandled?.();
      }
    };

    void playWhenReady();
  }, [
    areTracksReady,
    autoPlayOnReady,
    isPlaying,
    onAutoPlayOnReadyHandled,
    schedulePlayback,
    emitRecordingEvent,
  ]);

  useEffect(() => {
    // Track changes/unmounts cancel analysis before stale results can update the UI.
    harmonicRun.current?.abort(); harmonicRun.current = null;
    setChordTimeline([]);
    setChordStatus("");
    setIsHarmonicAnalysisRunning(false);
    return () => { harmonicRun.current?.abort(); harmonicRun.current = null; };
  }, [harmonyTracks, record.md5]);

  const canAnalyze = harmonyTracks.length > 0 && harmonyReady;
  const lyricToggles = <LyricToggles
    visible={lyricsVisible} chords={showChords} canAnalyze={canAnalyze} hasLyrics={!!lyrics?.lrc}
    onVisibleChange={visible => {
      if (requestedVisualizer === 'karaoke') setRequestedVisualizer('ink-tank');
      setShowLyrics(visible);
    }}
    onChordsChange={checked => {
      setShowChords(checked);
      if (checked && !chordTimeline.length && !isHarmonicAnalysisRunning) void handleHarmonicAnalyze();
    }}
  />;
  const lyricOverlay = lyricsVisible && <LyricOverlay
    lyrics={lyrics} title={playerTitle} currentTime={currentTime} duration={duration}
    tempo={tempo} pitch={pitch} captureOffset={captureOffset}
    onSave={replaying ? undefined : onSaveLyrics} seek={seekVisual}
    pitchCanvas={vocal ? vocalPitch : undefined} onRibbonSeek={handleCanvasSeek}
    timeline={showChords ? chordTimeline : undefined}
    status={showChords && watching ? chordStatus : ''}
  />;

  return (
    <div
      className={`player-shell${spotlightTrackId ? " player-shell--spotlight" : ""}`}
      style={{
        padding: 0,
        background: "transparent",
      }}
    >
      <div
        className="player-main-controls"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.6rem",
          flexWrap: "wrap",
          justifyContent: "space-between",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.6rem",
            flexWrap: "wrap",
            flex: 1,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <button
              type="button"
              className="player-transport-button"
              onClick={previousTrack}
              disabled={!hasPreviousTrack}
              aria-label="Previous track"
              style={{
                fontSize: "20px",
                height: "40px",
                lineHeight: 1,
                minWidth: "40px",
                padding: "0 0.45rem",
              }}
            >
              <span
                className="player-transport-icon player-transport-icon--previous"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              className={`player-transport-button${isPlaying ? " player-transport-button--active" : ""}`}
              onClick={() => void handlePlayPause()}
              disabled={!areTracksReady}
              title={transportError || undefined}
              aria-label={isPlaying ? "Pause" : "Play"}
              style={{
                fontSize: "20px",
                height: "40px",
                lineHeight: 1,
                minWidth: "44px",
                padding: "0 0.5rem",
              }}
            >
              <span
                className={`player-transport-icon player-transport-icon--${isPlaying ? "pause" : "play"}`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              className="player-transport-button"
              onClick={nextTrack}
              disabled={!hasNextTrack}
              aria-label="Next track"
              style={{
                fontSize: "20px",
                height: "40px",
                lineHeight: 1,
                minWidth: "40px",
                padding: "0 0.45rem",
              }}
            >
              <span
                className="player-transport-icon player-transport-icon--next"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              className={`player-record-button${isRecording ? " player-record-button--active" : ""}`}
              onClick={() => void handleRecordingButton()}
              disabled={recordingButtonDisabled}
              aria-label={
                isRecording ? "Stop and save recording" : "Start recording"
              }
              aria-pressed={isRecording}
              title={
                isRecording
                  ? "Stop and save recording"
                  : isPlaying
                    ? "Pause playback before recording"
                    : "Start recording"
              }
            >
              <span className="player-record-button__mark" aria-hidden="true" />
            </button>
          </div>
          {tracks.length ? (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  flex: 1,
                  minWidth: "200px",
                }}
              >
                <input
                  type="range"
                  aria-label="Playback position"
                  min={0}
                  max={duration || 0}
                  step={0.1}
                  value={Math.min(currentTime, duration || 0)}
                  onChange={handleSeekChange}
                  onPointerDown={handleSeekStart}
                  onPointerUp={handleSeekEnd}
                  onPointerCancel={handleSeekEnd}
                  onLostPointerCapture={handleSeekEnd}
                  onBlur={finishSeek}
                  style={{ flex: 1, minWidth: 0, verticalAlign: "middle", touchAction: "none" }}
                />
                <span style={{ whiteSpace: "nowrap", minWidth: "100px", fontSize: "0.85em" }}>
                  {formatPlaybackTime(currentTime)} / {formatPlaybackTime(duration)}
                </span>
              </div>
              <div className="player-tuning" aria-label="Tempo and pitch">
                <label>Tempo<input type="range" aria-label="Tempo" min="0.5" max="1.5" step="0.01" value={tempo}
                  disabled={!areTracksReady || !tempoSupported || replaying} title={!tempoSupported ? 'Update the ktv420 extension to change tempo.' : 'Change tempo, preserve pitch. Double-click to reset'}
                  onDoubleClick={() => applyTempoPitch(1,pitchRef.current)} onChange={event => { const rate = Number(event.target.value); applyTempoPitch(rate,pitchRef.current); }} /></label>
                <span className="player-tuning-value">{tempo.toFixed(2)}×</span>
                <label>Pitch<input type="range" aria-label="Pitch" title="Double-click to reset" min="-12" max="12" step="1" value={pitch} disabled={!areTracksReady || replaying}
                  onDoubleClick={() => applyTempoPitch(tempoRef.current,0)} onChange={event => applyTempoPitch(tempoRef.current,Number(event.target.value))} /></label>
                <span className="player-tuning-value">{pitch > 0 ? '+' : ''}{pitch} st</span>
              </div>
              {transportError && <p role="status">{transportError}</p>}
              <div className="player-song-heading">
                <h3>{playerTitle}</h3>
                <div className="player-harmony">
                  {harmonyTracks.length > 0 && <>
                    {chordStatus ? <span role="status">{chordStatus}</span> : currentChord && (
                      <span
                        aria-label="Detected chord"
                        title={currentChord.chord === "Unclear" ? "Not enough tonal evidence for a chord" : `${currentChord.confidence >= .85 ? "Strong" : "Tentative"} chord estimate`}
                      >
                        <span>{pitch ? "Source chord" : "Chord"}</span> <strong>{currentChord.chord}</strong>
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => { if (isHarmonicAnalysisRunning) harmonicRun.current?.abort(); else void handleHarmonicAnalyze(chordTimeline.length > 0); }}
                      disabled={!harmonyReady && !isHarmonicAnalysisRunning}
                      style={{
                        fontSize: "0.9em",
                        height: "32px",
                        padding: "0 0.6rem",
                      }}
                    >
                      {isHarmonicAnalysisRunning
                        ? "Cancel scan"
                        : chordTimeline.length
                          ? "Re-run harmony scan"
                          : "Analyze harmony"}
                    </button>
                  </>}
                  {!watching && lyricToggles}
                </div>
              </div>
            </>
          ) : (
            <p
              style={{
                color: "var(--ww-text-muted)",
                margin: 0,
              }}
            >
              {unavailableMessage ?? "No playable local files found."}
            </p>
          )}
        </div>
      </div>
      {tracks.length ? (
        <>
          <MixTools value={visualizerType} groups={groups} choreoSkin={choreoSkin} label={visualizerLabel} change={selectVisualizerType} disabled={replaying}
            step={stepVisualizer} watch={isCombinedVisualizer(visualizerType) ? ()=>onCombinedVisualizerExpandedChange(true) : undefined}/>
          {isCombinedVisualizer(visualizerType) ? <CombinedVisualizerPanel type={visualizerType} canvasRef={combinedCanvas} lyricToggles={lyricToggles}
            label={visualizerLabel} choreoSkin={choreoSkin}
            expanded={combinedVisualizerExpanded} onExpandedChange={onCombinedVisualizerExpandedChange}
            ready={areTracksReady} playing={isPlaying} playback={()=>void handlePlayPause()} cycle={stepVisualizer}>
            {lyricOverlay}
          </CombinedVisualizerPanel> : lyricOverlay}
          <div className="player-track-list" style={{ marginTop: "1rem" }}>
            {tracks.filter((track) => !track.isInput).map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                hideCanvas={isCombinedVisualizer(visualizerType)}
                seekable={visualizerType === "time-ribbon" || visualizerType === "super-time-ribbon" || visualizerType === "pitch-ribbon"}
                volume={volumes[track.id] ?? 1}
                isMuted={!!trackMuteStates[track.id]}
                isLocked={!!trackLockStates[track.id]}
                effectType={effectTypes[track.id] ?? "wah"}
                effectValue={
                  effectValues[track.id] ??
                  getDefaultEffectValue(effectTypes[track.id] ?? "wah")
                }
                effectOptions={audioEffectOptions}
                leadStatus={leadStatus[track.id]}
                effectSettings={effectSettings[track.id] ?? defaultEffectSettings}
                onVolumeChange={handleVolumeChange}
                onVolumeReset={handleVolumeReset}
                onEffectValueChange={handleEffectValueChange}
                onEffectTypeChange={handleEffectTypeChange}
                onResetEffect={handleEffectReset}
                onToggleMute={toggleTrackMute}
                onToggleLock={toggleTrackLock}
                isSpotlighted={spotlightTrackId === track.id}
                onToggleSpotlight={() => { if (!isCombinedVisualizer(visualizerType)) toggleTrackSpotlight(track); }}
                registerCanvas={(ref) => {
                  canvasRefs.current[track.id] = ref;
                }}
                onCanvasSeek={handleCanvasSeek}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}

function roundTrackTime(value: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.round(value * 1000) / 1000);
}

function roundDuration(value: number) {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.max(0, Math.round(value * 1000) / 1000);
}
