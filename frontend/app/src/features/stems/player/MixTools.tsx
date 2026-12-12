import { useState } from 'react';
import { VisualizerPicker } from './VisualizerPicker';
import type { VisualizerType } from './types';
import { visualizerOptions } from './visualizerOptions';

export function MixTools({
  value,
  change,
  step,
  watch,
  disabled,
}: {
  value: VisualizerType;
  change: (value: VisualizerType) => void;
  step: (direction: number) => void;
  watch?: () => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const name = visualizerOptions.find((o) => o.value === value)?.label ?? 'Visuals';
  return (
    <div className="mix-tools">
      <div className="scene-nav">
        <button type="button" disabled={disabled} onClick={() => step(-1)} aria-label="Previous visualizer">
          ‹
        </button>
        <button
          type="button"
          disabled={disabled}
          className="scene-choice"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {name} <span aria-hidden="true">{open ? '▴' : '▾'}</span>
        </button>
        <button type="button" disabled={disabled} onClick={() => step(1)} aria-label="Next visualizer">
          ›
        </button>
        {watch && (
          <button type="button" onClick={watch}>
            Watch
          </button>
        )}
      </div>
      {open && (
        <VisualizerPicker
          value={value}
          onChange={(next) => {
            change(next);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
