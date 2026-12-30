import { useEffect, useRef } from 'react';
import { getVisualizerButtonStyle } from './playerStyles';
import type { VisualizerType } from './types';
import type { ChoreoSkinControl } from './useChoreoSkin';
import { visualizerGroups } from './visualizerOptions';
import { drawPortrait } from './visuals/choreo/costumes';
import { skins } from './visuals/choreo/skins';

export function SkinPortrait({ skin }: { skin: typeof skins[number] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) drawPortrait(ref.current, skin.id);
  }, [skin]);
  return <canvas aria-hidden="true" className="skin-portrait" ref={ref} width={96} height={96}
    style={{ background: `linear-gradient(135deg, ${skin.colors[0]}66, ${skin.colors[1]}33)` }} />;
}

export function VisualizerPicker({ value, onChange, hidden = false, groups = visualizerGroups, choreoSkin }: {
  value: VisualizerType; onChange: (value: VisualizerType) => void; hidden?: boolean;
  groups?: typeof visualizerGroups;
  choreoSkin?: ChoreoSkinControl;
}) {
  return <section className="player-visualizer-picker" aria-label="Visualizer" hidden={hidden}>
    {groups.map(group => {
      const piece = group.options.find(option => option.value === 'choreo');
      return <div className="player-visualizer-group" role="group" aria-label={group.label} key={group.label}>
        <h3>{group.label}</h3>
        {piece && <span className="choreo-caption">{piece.label} · Each skin changes the stage</span>}
        <div className={piece && choreoSkin ? 'player-visualizer-grid choreo-skins' : 'player-visualizer-grid'}>
          {piece && choreoSkin ? skins.map(skin => {
            const selected = value === 'choreo' && choreoSkin.current.id === skin.id;
            return <button key={skin.id} type="button" onClick={() => {
              choreoSkin.choose(skin.id);
              onChange('choreo');
            }} style={getVisualizerButtonStyle(selected)} aria-pressed={selected}
              aria-label={`${skin.label} skin · ${piece.label}`} aria-description={skin.setting} title={piece.hint}>
              <SkinPortrait skin={skin} />
              <span>{skin.label}<small>{skin.setting}</small></span>
            </button>;
          }) : group.options.map(option => <button key={option.value} type="button"
            onClick={() => onChange(option.value)} style={getVisualizerButtonStyle(value === option.value)}
            aria-pressed={value === option.value} aria-label={`${option.label} ${option.hint}`} title={option.hint}>
            {group.label === 'Scenes' && <span aria-hidden="true" className={'scene-sample sample-'+option.value}/>}
            {option.label}
          </button>)}
        </div>
      </div>;
    })}
  </section>;
}
