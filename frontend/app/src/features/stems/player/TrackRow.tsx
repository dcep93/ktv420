import { useRef, type CSSProperties, type PointerEvent, type TouchEvent } from "react";

import { type AudioEffectOption, type AudioEffectType, type EffectSettings, getEffectOption, effectAmountLabel, effectPercent, normalizedAmount, effectGroups, getDefaultEffectValue } from "./audioEffects";
import { type Track } from "./types";
import { storedVolumeToSlider } from "./stemVolumeControl";
import { isVolumeDoubleTap, type VolumeTaps } from "./volumeTap";

type TrackRowProps = {
  track: Track;
  hideCanvas?: boolean;
  seekable?: boolean;
  volume: number; // Legacy stored coordinate; converted only for display.
  isMuted: boolean;
  isLocked: boolean;
  effectType: AudioEffectType;
  effectValue: number;
  leadStatus?: string;
  effectOptions: AudioEffectOption[];
  effectSettings: EffectSettings;
  onVolumeChange: (trackId: string, sliderPosition: number) => void;
  onVolumeReset: (trackId: string) => void;
  onEffectValueChange: (trackId: string, value: number) => void;
  onEffectTypeChange: (trackId: string, value: AudioEffectType) => void;
  onResetEffect: (trackId: string) => void;
  onToggleMute: (trackId: string, exclusive: boolean) => void;
  onToggleLock: (trackId: string, exclusive: boolean) => void;
  isSpotlighted: boolean;
  onToggleSpotlight: () => void;
  registerCanvas: (canvas: HTMLCanvasElement | null) => void;
  onCanvasSeek: (event: PointerEvent<HTMLCanvasElement>) => void;
};

export function TrackRow({
  track,
  hideCanvas = false,
  seekable = false,
  volume,
  isMuted,
  isLocked,
  effectType,
  effectValue,
  effectOptions, effectSettings, leadStatus,
  onVolumeChange,
  onVolumeReset,
  onEffectValueChange,
  onEffectTypeChange,
  onResetEffect,
  onToggleMute,
  onToggleLock,
  isSpotlighted,
  onToggleSpotlight,
  registerCanvas,
  onCanvasSeek,
}: TrackRowProps) {
  const volumeTaps = useRef<VolumeTaps>({});
  const handleVolumeTouch = (event: TouchEvent<HTMLInputElement>) => {
    if (isVolumeDoubleTap(volumeTaps.current, event)) {
      event.preventDefault();
      onVolumeReset(track.id);
    }
  };
  const label = track.isInput
    ? "Original"
    : track.name.replace(/\.(wav|mp3)$/i, "").replace(/^./, (letter) => letter.toUpperCase());
  const selectedEffect = getEffectOption(effectType);
  const effectDescription = selectedEffect.description;
  const neutral = getDefaultEffectValue(effectType);
  const value = effectSettings.bypass ? neutral : effectValue;
  const amountLabel = effectAmountLabel(effectType, value);

  const controlButtonStyle = (isActive: boolean): CSSProperties => ({
    borderRadius: "99rem",
    border: isActive
      ? "0.0625rem solid var(--ww-accent-amber)"
      : "0.0625rem solid var(--ww-border)",
    background: isActive
      ? "var(--ww-audio-bg)"
      : "var(--ktv-control-bg)",
    color: isActive ? "var(--ww-text-strong)" : "var(--ww-text)",
    padding: "0.38rem 0.77rem",
    letterSpacing: "0.02em",
    fontWeight: isActive ? 800 : 600,
    minWidth: "4.875rem",
    boxShadow: isActive
      ? "inset 0 0 0 0.0625rem var(--ww-audio-border)"
      : "none",
    transition: "all 160ms ease",
    cursor: "pointer",
  });

  return (
    <div
      key={track.id}
      className={`player-track-row${isSpotlighted ? " player-track-row--spotlight" : ""}`}
      style={{
        background: "var(--ww-panel-strong)",
        border: "0.0625rem solid var(--ww-border-strong)",
        borderRadius: "0.4375rem",
        boxShadow: "0 0.5625rem 1.25rem rgba(0, 0, 0, 0.24)",
        marginBottom: "0.72rem",
        padding: "0.64rem",
      }}
    >
      <div
        className="player-track-row__header"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.43rem",
          flexWrap: "wrap",
          justifyContent: "space-between",
          marginBottom: "0.34rem",
        }}
      >
        <button
          type="button"
          className="player-track-row__name"
          onClick={onToggleSpotlight}
          disabled={hideCanvas}
          aria-pressed={isSpotlighted}
          title={hideCanvas ? "This visualizer shows the whole mix" : isSpotlighted ? "Exit spotlight view" : "Spotlight track"}
          style={{ minWidth: "187px", fontWeight: 600, color: "var(--ww-text)" }}
        >
          {label}
        </button>
        <div
          style={{
            alignItems: "center",
            display: "flex",
            flex: "0 1 357px",
            gap: "0.34rem",
            minWidth: "238px",
          }}
        >
          <input
            type="range"
            aria-label={`${label} volume`}
            title="Double-tap or double-click to reset to 100%"
            min={0}
            max={2}
            step={0.01}
            value={storedVolumeToSlider(volume)}
            onChange={(event) =>
              onVolumeChange(track.id, Number(event.target.value))
            }
            onDoubleClick={() => onVolumeReset(track.id)}
            onTouchStart={handleVolumeTouch}
            onTouchMove={handleVolumeTouch}
            onTouchEnd={handleVolumeTouch}
            onTouchCancel={handleVolumeTouch}
            style={{ flex: "0 1 187px", minWidth: "119px", touchAction: "manipulation" }}
          />
          <button
            type="button"
            onClick={(event) => onToggleMute(track.id, event.detail === 2)}
            style={controlButtonStyle(isMuted)}
            aria-pressed={isMuted}
            aria-label={isMuted ? "Unmute" : "Mute"}
            title={`${isMuted ? "Unmute" : "Mute"} · Double-click to mute only ${label}`}
          >
            🔇
          </button>
          <button
            type="button"
            onClick={(event) => onToggleLock(track.id, event.detail === 2)}
            style={controlButtonStyle(isLocked)}
            aria-pressed={isLocked}
            aria-label={`${isLocked ? "Unlock" : "Lock"} ${label} volume`}
            title={`${isLocked ? "Unlock" : "Lock"} · Double-click to lock only ${label}`}
          >
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{verticalAlign:'middle'}}>
              <rect x="5" y="10" width="14" height="11" rx="2" />
              <path d={isLocked ? 'M8 10V7a4 4 0 0 1 8 0v3' : 'M8 10V7a4 4 0 0 1 8 0'} />
              <path d="M12 14v3" />
            </svg>
          </button>
        </div>
        <div className="stem-effect-controls">
          <label
            style={{ display: "flex", alignItems: "center", gap: "0.34rem" }}
          >
            <span
              title={effectDescription}
              style={{ color: "var(--ww-text-soft)", fontWeight: 600 }}
            >
              Effect
            </span>
            <select
              aria-label={`${label} effect`}
              value={effectType}
              onChange={(event) =>
                onEffectTypeChange(track.id, event.target.value as AudioEffectType)
              }
              style={{
                background: "var(--ww-panel-strong)",
                border: "1px solid var(--ww-border)",
                color: "var(--ww-text)",
                padding: "0.21rem 0.34rem",
                borderRadius: "7px",
              }}
            >
              {!effectOptions.some(option=>option.value===effectType) && <option value={effectType}>{selectedEffect.label} (saved)</option>}
              {effectGroups.map(group => (
                <optgroup key={group} label={group}>
                  {effectOptions.filter(option => option.group === group).map(option => (
                    <option key={option.value} value={option.value} title={option.description}>{option.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <input
              type="range"
              aria-label={`${label} effect amount`}
              min={neutral ? -100 : 0}
              max={100}
              step={1}
              value={effectPercent(effectType, value)}
              aria-valuetext={amountLabel}
              title={`${effectDescription} Double-click to reset to 0%.`}
              onChange={event =>
                onEffectValueChange(track.id, normalizedAmount(effectType, Number(event.target.value)))
              }
              onDoubleClick={() => onResetEffect(track.id)}
              style={{ width: "102px" }}
            />
          </label>
          <span className="stem-effect-value">{amountLabel}</span>
        </div>
      </div>
      {effectType === 'lead-harmonizer' && leadStatus &&
        <small role="status" style={{color:'var(--ww-text-soft)'}}>{leadStatus}</small>}
      {!hideCanvas && <div className="player-track-row__canvas" style={{ marginTop: "0.34rem" }}>
        <canvas
          ref={registerCanvas}
          width={520}
          height={102}
          aria-label={`${label} visualization`}
          onPointerDown={seekable ? onCanvasSeek : undefined}
          style={{
            border: "1px solid var(--ww-border)",
            background: "linear-gradient(90deg, #120d0b, #1a1411)",
            width: "100%",
            display: "block",
            cursor: seekable ? "pointer" : "default",
          }}
        />
      </div>}
    </div>
  );
}
