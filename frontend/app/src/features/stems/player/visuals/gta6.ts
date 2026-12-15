import { partyTravel } from './cinema/drive';
import { beginVisualizer } from './canvas';
import { vocalLight, type StemVoice } from './stemScene';
import { createGta6AudioState, updateGta6Audio } from './gta6Audio';
import { gta6Distance, gta6Time, gta6View, gta6Point } from './gta6Route';
import { drawGta6Sky, drawGta6Road } from './gta6Environment';
import { drawCoupe, roadHeading } from './gta6Car';
import { drawGtaPartySky, drawGtaPartyRoad } from './gtaPartyEnvironment';
import { gta6BassDrive } from './gta6Effects';

const states=new WeakMap<HTMLCanvasElement,{audio:ReturnType<typeof createGta6AudioState>;party:boolean;cityLight:number}>();
export function resetGta6(canvas:HTMLCanvasElement) { states.delete(canvas); }

export function drawGta6(canvas:HTMLCanvasElement,voices:StemVoice[],time:number,playing:boolean,party=false) {
  const surface=beginVisualizer(canvas);if(!surface)return;
  const {context:c,width:w,height:h}=surface;
  try {
    let state=states.get(canvas);
    if(!state||state.party!==party){state={audio:createGta6AudioState(),party,cityLight:0};states.set(canvas,state);}
    const {audio}=state;
    const t=gta6Time(time),v=gta6View(w,h);
    // The Canvas track uses a different world scale from the GPU road.
    const d=gta6Distance(party ? partyTravel(t) / 30 : t);
    const dt=t-audio.lastTime;
    updateGta6Audio(audio,voices,t,playing);
    state.cityLight=audio.levels.vocals ? vocalLight(state.cityLight,audio.targets.vocals,dt) : 0;
    const lights={...audio.levels,bass:gta6BassDrive(audio,party),vocals:state.cityLight};
    if(party){drawGtaPartySky(c,v,d,lights);drawGtaPartyRoad(c,v,d,lights,audio);}
    else {
      drawGta6Sky(c,v,d,lights);
      drawGta6Road(c,v,d,lights,audio);
    }
    // Tail-light pools follow the asphalt below the single centered car.
    const carScale=v.focal/v.carZ,cy=h*.8;
    for(const side of [-1,1]) {
      const x=w*.5+side*carScale*.9;
      const reflection=c.createLinearGradient(x,cy,x,h*.99);
      reflection.addColorStop(0,`rgba(255,40,96,${party?.18+lights.bass*.14:.12+lights.bass*.06})`);reflection.addColorStop(1,'rgba(255,40,96,0)');
      c.fillStyle=reflection;c.beginPath();c.moveTo(x-carScale*.2,cy);c.lineTo(x+carScale*.2,cy);
      c.lineTo(x+carScale*.42,h*.99);c.lineTo(x-carScale*.42,h*.99);c.closePath();c.fill();
    }
    const offset = (z: number) => (gta6Point(v,d,z,0).x - w*.5)*z/v.focal;
    const yaw = roadHeading(offset,v.carZ,party ? 90 : 55);
    drawCoupe(c, {
      x: w*.5, y: cy, horizon: v.horizon, halfWidth: Math.min(carScale*1.48,w*.185), yaw,
      zoom: party, bass: lights.bass, beat: lights.drums, other: lights.other, travel: d,
    });
    const vignette=c.createLinearGradient(0,0,w,0);
    vignette.addColorStop(0,'rgba(3,4,15,.42)');vignette.addColorStop(.22,'rgba(3,4,15,0)');
    vignette.addColorStop(.78,'rgba(3,4,15,0)');vignette.addColorStop(1,'rgba(3,4,15,.42)');
    c.fillStyle=vignette;c.fillRect(0,0,w,h);
  } finally { c.restore(); }
}
