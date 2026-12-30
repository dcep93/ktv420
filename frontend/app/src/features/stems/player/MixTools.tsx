import { useState } from 'react';
import { VisualizerPicker } from './VisualizerPicker';
import type { ChoreoSkinControl } from './useChoreoSkin';
import type { VisualizerType } from './types';
import type { visualizerGroups } from './visualizerOptions';

export function MixTools({
  value,
  groups,
  choreoSkin,
  label = 'Visuals',
  change,
  step,
  watch,
  disabled,
}: {
  value: VisualizerType;
  groups: typeof visualizerGroups;
  choreoSkin: ChoreoSkinControl;
  label?: string;
  change: (value: VisualizerType) => void;
  step: (direction: number) => void;
  watch?: () => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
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
          {label} <span aria-hidden="true">{open ? '▴' : '▾'}</span>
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
          groups={groups}
          choreoSkin={choreoSkin}
          onChange={(next) => {
            change(next);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
