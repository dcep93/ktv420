import { isCinema } from './visuals/cinema/render';
import { useEffect, useState, useRef, type RefObject } from 'react';
import { visualizerOptions } from './visualizerOptions';
import { isCombinedVisualizer, combinedVisualizers, type CombinedVisualizerType } from './visuals/combinedVisualizers';

export function CombinedVisualizerPanel({
  type,
  canvasRef,
  expanded,
  onExpandedChange,
  ready,
  playing,
  playback,
  change,
}: {
  type: CombinedVisualizerType;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  ready: boolean;
  playing: boolean;
  playback: () => void;
  change: (type: CombinedVisualizerType) => void;
}) {
  const scene = combinedVisualizers[type];
  const [hidden, setHidden] = useState(false);
  const timer = useRef<number>(0);
  const show = () => {
    clearTimeout(timer.current);
    setHidden(false);
    timer.current = window.setTimeout(() => setHidden(true), 2200);
  };
  useEffect(() => {
    if (!expanded) return;
    canvasRef.current?.focus({ preventScroll: true });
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
  }, [expanded, onExpandedChange, canvasRef]);
  const cycle = (step: number) => {
    const scenes = visualizerOptions.map((o) => o.value).filter(isCombinedVisualizer);
    change(scenes[(scenes.indexOf(type) + step + scenes.length) % scenes.length]);
  };
  const toggle = () => onExpandedChange(!expanded);
  return (
    <section
      onPointerMove={expanded ? show : undefined}
      className={
        'combined-visualizer' +
        (expanded ? ' combined-visualizer--expanded' : '') +
        (hidden && playing ? ' is-idle' : '')
      }
    >
      {isCinema(type) && <div className="scene-world" aria-hidden="true" />}
      <canvas
        data-cinema={isCinema(type) || type === 'resonance-plate' || undefined}
        ref={canvasRef}
        role="button"
        tabIndex={0}
        aria-label={scene.label + (expanded ? ': restore compact view' : ': expand to full height')}
        aria-pressed={expanded}
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.repeat) {
            e.preventDefault();
            toggle();
          }
        }}
      />
      {expanded && (
        <div className="watch-controls" onFocus={show}>
          <button onClick={() => cycle(-1)} aria-label="Previous scene">
            ‹
          </button>
          <span>{scene.label}</span>
          <button onClick={() => cycle(1)} aria-label="Next scene">
            ›
          </button>
          <button disabled={!ready} onClick={playback}>
            {playing ? 'Pause' : 'Play'}
          </button>
          <button onClick={toggle}>Mixer</button>
        </div>
      )}
    </section>
  );
}
