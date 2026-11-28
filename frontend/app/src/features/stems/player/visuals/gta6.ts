import { beginVisualizer } from './canvas';
import { createStemSceneState, updateStemScene, type StemVoice } from './stemScene';
import { gta6Distance, gta6Time, gta6View } from './gta6Route';
import { drawGta6Sky, drawGta6Road } from './gta6Environment';
import { drawGta6Car } from './gta6Car';

const states=new WeakMap<HTMLCanvasElement,ReturnType<typeof createStemSceneState>>();
export function resetGta6(canvas:HTMLCanvasElement) { states.delete(canvas); }

export function drawGta6(canvas:HTMLCanvasElement,voices:StemVoice[],time:number,playing:boolean) {
  const surface=beginVisualizer(canvas);if(!surface)return;
  const {context:c,width:w,height:h}=surface;
  try {
    let audio=states.get(canvas);
    if(!audio){audio=createStemSceneState();states.set(canvas,audio);}
    const t=gta6Time(time),v=gta6View(w,h),d=gta6Distance(t);
    const {levels,pulse}=updateStemScene(audio,voices,t,playing);
    const lights={bass:Math.min(1,levels.bass+levels.original*.8),drums:Math.min(1,levels.drums+pulse*.4+levels.original*.65),
      vocals:Math.min(1,levels.vocals+levels.original*.75),other:Math.min(1,levels.other+levels.original*.7)};
    drawGta6Sky(c,v,d,lights);drawGta6Road(c,v,d,lights);
    // Tail-light pools follow the asphalt below the single centered car.
    const carScale=v.focal/v.carZ,cy=h*.8;
    for(const side of [-1,1]) {
      const x=w*.5+side*carScale*.9;
      const reflection=c.createLinearGradient(x,cy,x,h*.99);
      reflection.addColorStop(0,`rgba(255,40,96,${.18+lights.bass*.14})`);reflection.addColorStop(1,'rgba(255,40,96,0)');
      c.fillStyle=reflection;c.beginPath();c.moveTo(x-carScale*.2,cy);c.lineTo(x+carScale*.2,cy);
      c.lineTo(x+carScale*.42,h*.99);c.lineTo(x-carScale*.42,h*.99);c.closePath();c.fill();
    }
    drawGta6Car(c,v,d,lights.bass,lights.drums);
    const vignette=c.createLinearGradient(0,0,w,0);
    vignette.addColorStop(0,'rgba(3,4,15,.42)');vignette.addColorStop(.22,'rgba(3,4,15,0)');
    vignette.addColorStop(.78,'rgba(3,4,15,0)');vignette.addColorStop(1,'rgba(3,4,15,.42)');
    c.fillStyle=vignette;c.fillRect(0,0,w,h);
  } finally { c.restore(); }
}
