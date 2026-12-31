import { SkinPortrait } from './VisualizerPicker';
import type { ChoreoSkinControl } from './useChoreoSkin';
import { skins } from './visuals/choreo/skins';
import { isCinema } from './visuals/cinema/render';
import { useEffect, useState, useRef, type RefObject } from 'react';
import { combinedVisualizers, type CombinedVisualizerType } from './visuals/combinedVisualizers';

export function CombinedVisualizerPanel({
  type,
  label = combinedVisualizers[type].label,
  choreoSkin,
  canvasRef,
  children,
  lyricsToggle,
  expanded,
  onExpandedChange,
  ready,
  playing,
  playback,
  cycle,
}: {
  type: CombinedVisualizerType;
  label?: string;
  choreoSkin: ChoreoSkinControl;
  children?: React.ReactNode;
  lyricsToggle?: React.ReactNode;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  ready: boolean;
  playing: boolean;
  playback: () => void;
  cycle: (step: number) => void;
}) {
  const [hidden, setHidden] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const timer = useRef<number>(0);
  const show = () => {
    clearTimeout(timer.current);
    setHidden(false);
    timer.current = window.setTimeout(() => setHidden(true), 2200);
  };
  useEffect(() => {
    if (!expanded) return;
    panel.current?.querySelector('canvas')?.focus({ preventScroll: true });
    const start = window.setTimeout(show, 0);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onExpandedChange(false);
      }
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      clearTimeout(start);
      clearTimeout(timer.current);
    };
  }, [expanded, onExpandedChange, type]);
  const toggle = () => onExpandedChange(!expanded);
  return (
    <section ref={panel}
      onPointerMove={expanded ? show : undefined}
      className={
        'combined-visualizer' + (children ? ' has-lyrics' : '') +
        (expanded ? ' combined-visualizer--expanded' : '') +
        (hidden && playing ? ' is-idle' : '')
      }
    >
      {/* Keep the previous GPU background behind the canvas until the next scene paints. */}
      <div className="scene-world" aria-hidden="true" />
      <canvas
        data-cinema={isCinema(type) || type === 'resonance-plate' || undefined}
        ref={canvasRef}
        role="button"
        tabIndex={0}
        aria-label={label + (expanded ? ': restore compact view' : ': expand to full height')}
        aria-pressed={expanded}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.repeat) {
            e.preventDefault();
            toggle();
          }
        }}
      />
      {children}
      {expanded && (
        <div className="watch-controls" onFocus={show}>
          <button onClick={() => cycle(-1)} aria-label="Previous scene">
            ‹
          </button>
          {type === 'choreo' ? (
            <button type="button" className="watch-skin" title="Change skin"
              aria-label={`Change skin, currently ${choreoSkin.current.label}`}
              onClick={() => {
                const index = skins.findIndex(skin => skin.id === choreoSkin.current.id);
                choreoSkin.choose(skins[(index + 1) % skins.length].id);
                show();
              }}>
              <SkinPortrait skin={choreoSkin.current} />
              <span>{choreoSkin.current.label}</span>
              <span aria-hidden="true">↻</span>
            </button>
          ) : <span>{label}</span>}
          <button onClick={() => cycle(1)} aria-label="Next scene">
            ›
          </button>
          <button disabled={!ready} onClick={playback}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <div className="watch-options">
            <button onClick={toggle}>Mixer</button>
            {lyricsToggle}
          </div>
        </div>
      )}
    </section>
  );
}
