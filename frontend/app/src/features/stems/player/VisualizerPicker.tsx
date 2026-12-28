import { getVisualizerButtonStyle } from './playerStyles';
import type { VisualizerType } from './types';
import { visualizerGroups } from './visualizerOptions';

export function VisualizerPicker({ value, onChange, hidden = false, groups = visualizerGroups }: {
  value: VisualizerType; onChange: (value: VisualizerType) => void; hidden?: boolean;
  groups?: typeof visualizerGroups;
}) {
  return <section className="player-visualizer-picker" aria-label="Visualizer" hidden={hidden}>
    {groups.map(group => <div className="player-visualizer-group" role="group" aria-label={group.label} key={group.label}>
      <h3>{group.label}</h3>
      <div className="player-visualizer-grid">
        {group.options.map(option => <button key={option.value} type="button"
          onClick={() => onChange(option.value)} style={getVisualizerButtonStyle(value === option.value)}
          aria-pressed={value === option.value} aria-label={`${option.label} ${option.hint}`} title={option.hint}>
          {group.label !== 'Signal' && <span aria-hidden="true" className={'scene-sample sample-'+option.value}/>}
          {option.label}
        </button>)}
      </div>
    </div>)}
  </section>;
}
