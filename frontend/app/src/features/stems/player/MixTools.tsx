import { useRef, useState, type ReactNode } from 'react';
import { validSnapshot, type MixerSnapshot } from '../../local/recording';
import { isAudioEffect } from './effects/catalog';
import { supportsVisualizer } from './visualizerOptions';

const presetKey = 'ktv420.presets.v1';
type Preset = { name: string; mix: MixerSnapshot };
function readPresets(): Preset[] {
  try {
    const value = JSON.parse(localStorage.getItem(presetKey) ?? '[]');
    if (Array.isArray(value))
      return value.filter(
        (p) =>
          typeof p?.name === 'string' &&
          validSnapshot(p.mix) &&
          supportsVisualizer(p.mix.visualizer) &&
          p.mix.stems.every((s: MixerSnapshot['stems'][number]) => isAudioEffect(s.effect)),
      );
  } catch {
    /* storage may be unavailable */
  }
  return [];
}
export function MixTools({
  children,
  scene,
  expanded,
  watch,
  disabled,
  undo,
  apply,
  snapshot,
}: {
  children: ReactNode;
  scene: string;
  expanded: boolean;
  watch?: (expanded: boolean) => void;
  disabled: boolean;
  undo: () => void;
  apply: (mix: MixerSnapshot) => void;
  snapshot: () => MixerSnapshot;
}) {
  const [presets, setPresets] = useState(readPresets);
  const [warning, setWarning] = useState('');
  const details = useRef<HTMLDetailsElement>(null);
  const update = (next: Preset[]) => {
    try {
      localStorage.setItem(presetKey, JSON.stringify(next));
      setPresets(next);
      setWarning('');
    } catch {
      setWarning('Could not save mixes.');
    }
  };
  return (
    <div className="mix-tools">
      <details
        ref={details}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest('button') && details.current) details.current.open = false;
        }}
      >
        <summary>{scene}</summary>
        {children}
      </details>
      {watch && (
        <button type="button" onClick={() => watch(!expanded)}>
          {expanded ? 'Mixer' : 'Watch'}
        </button>
      )}
      <details className="mix-options">
        <summary aria-label="Mix options">•••</summary>
        <div>
          <button disabled={disabled} onClick={undo}>
            Undo
          </button>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const name = String(new FormData(event.currentTarget).get('name') || '').trim();
              if (!name || disabled) return;
              const mix = snapshot();
              delete mix.music;
              update([{ name, mix }, ...presets.filter((p) => p.name !== name)]);
              event.currentTarget.reset();
            }}
          >
            <input aria-label="Mix name" name="name" placeholder="Mix name" maxLength={48} required />
            <button disabled={disabled}>Save</button>
          </form>
          {warning && <small role="alert">{warning}</small>}
          {presets.map((p) => (
            <div key={p.name}>
              <button disabled={disabled} onClick={() => apply(p.mix)}>
                {p.name}
              </button>
              <button aria-label={'Forget ' + p.name} onClick={() => update(presets.filter((s) => s !== p))}>
                ×
              </button>
            </div>
          ))}
          <small>
            Space Play / pause · ← → Visuals
            <br />
            Double-click Reset slider
          </small>
        </div>
      </details>
    </div>
  );
}
