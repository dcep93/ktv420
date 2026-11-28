import type { Gta6View } from './gta6Route';
import { gta6Point } from './gta6Route';

/** A single rear-view coupe, anchored exactly to the projected road center. */
export function drawGtaPartyCar(c:CanvasRenderingContext2D,v:Gta6View,distance:number,bass:number,lamps:number) {
  const p=gta6Point(v,distance,v.carZ,0),s=p.scale*2.7;
  c.save();c.translate(p.x,p.y);
  const shape=(points:number[][],fill:string|CanvasGradient)=>{
    c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x*s,y*s):c.moveTo(x*s,y*s));c.closePath();c.fillStyle=fill;c.fill();
  };
  const ellipse=(x:number,y:number,rx:number,ry:number,fill:string|CanvasGradient)=>{
    c.beginPath();c.ellipse(x*s,y*s,rx*s,ry*s,0,0,Math.PI*2);c.fillStyle=fill;c.fill();
  };
  ellipse(0,.055,.65,.105,'rgba(0,0,8,.74)');
  // Saturated core and a wide, softer pool illuminate the lane beyond the tires.
  if(bass>0) {
    const radius=s*(.95+bass*.9);
    const pool=c.createRadialGradient(0,.1*s,s*.12,0,.1*s,radius);
    pool.addColorStop(0,`rgba(35,240,255,${bass*.74})`);
    pool.addColorStop(.55,`rgba(0,208,255,${bass*.48})`);
    pool.addColorStop(1,'rgba(0,185,255,0)');
    ellipse(0,.1,.95+bass*.9,.1+bass*.22,pool);
    ellipse(0,.08,.68+bass*.22,.04+bass*.055,`rgba(75,245,255,${bass*.38})`);
  }
  // Wide cyan pool grows across the car's lane, with a sustained bass core.
  for(let i=3;i>0;i--)ellipse(0,.055,.58+i*(.065+bass*.13),.025+i*(.025+bass*.035),`rgba(19,210,255,${(.025+bass*.3)/i})`);
  // Tire sidewalls and flared wheel arches stay symmetric around the centerline.
  shape([[-.52,-.27],[-.37,-.28],[-.35,.015],[-.52,.015],[-.56,-.06]],'#050611');
  shape([[.52,-.27],[.37,-.28],[.35,.015],[.52,.015],[.56,-.06]],'#050611');
  const body=c.createLinearGradient(0,-.46*s,0,.01*s);
  body.addColorStop(0,'#a3bbc7');body.addColorStop(.25,'#345368');body.addColorStop(.5,'#4a647f');body.addColorStop(.57,'#17273f');body.addColorStop(1,'#070e21');
  shape([[-.53,-.08],[-.56,-.29],[-.43,-.4],[-.31,-.58],[.31,-.58],[.43,-.4],[.56,-.29],[.53,-.08],[.39,-.015],[-.39,-.015]],body);
  shape([[-.34,-.43],[-.27,-.56],[.27,-.56],[.34,-.43]],'#122436');
  shape([[-.29,-.52],[-.25,-.548],[.25,-.548],[.29,-.52]],'#547184');
  shape([[-.35,-.415],[-.29,-.435],[.29,-.435],[.35,-.415]],'#c5c9ce');
  // Engine-deck louvers, fender highlights and mirrors.
  for(let i=0;i<5;i++)shape([[-.27-i*.014,-.405+i*.018],[.27+i*.014,-.405+i*.018],[.28+i*.014,-.396+i*.018],[-.28-i*.014,-.396+i*.018]],'#102033');
  shape([[-.53,-.28],[-.45,-.38],[-.35,-.43],[-.42,-.29]],'#7592a5');
  shape([[.53,-.28],[.45,-.38],[.35,-.43],[.42,-.29]],'#4c718a');
  shape([[-.42,-.43],[-.5,-.44],[-.51,-.4],[-.43,-.39]],'#708399');
  shape([[.42,-.43],[.5,-.44],[.51,-.4],[.43,-.39]],'#708399');
  shape([[-.4,-.3],[-.36,-.3],[-.36,-.38],[-.4,-.38]],'#050e1d');
  shape([[.4,-.3],[.36,-.3],[.36,-.38],[.4,-.38]],'#050e1d');
  shape([[-.61,-.365],[-.56,-.4],[.56,-.4],[.61,-.365],[.58,-.33],[-.58,-.33]],'#091225');
  shape([[-.58,-.395],[.58,-.395],[.6,-.378],[-.6,-.378]],'#97a7b5');
  // Broad rear fascia, split red LED signatures and a recessed grille.
  shape([[-.5,-.245],[.5,-.245],[.46,-.11],[-.46,-.11]],'#081121');
  for(const side of [-1,1]) {
    for(let i=3;i>0;i--)shape([[side*.12,-.26-i*.008],[side*.51,-.26-i*.008],[side*.51,-.19+i*.008],[side*.12,-.19+i*.008]],`rgba(255,35,91,${.035+lamps*.022})`);
    shape([[side*.13,-.246],[side*.48,-.246],[side*.47,-.209],[side*.13,-.218]],'#ff4166');
    shape([[side*.14,-.243],[side*.47,-.243],[side*.47,-.233],[side*.14,-.233]],'#ffafaf');
    ellipse(side*.36,-.075,.046,.022,'#647588');ellipse(side*.36,-.075,.033,.013,'#03040a');
  }
  for(let i=0;i<9;i++)shape([[-.27+i*.062,-.17],[-.24+i*.062,-.17],[-.24+i*.062,-.12],[-.27+i*.062,-.12]],'#273345');
  shape([[-.055,-.217],[.055,-.217],[.042,-.201],[-.042,-.201]],'#d2e2e9');
  shape([[-.21,-.105],[.21,-.105],[.16,-.047],[-.16,-.047]],'#020710');
  for(const x of [-.12,0,.12])shape([[x-.012,-.1],[x+.012,-.1],[x+.017,-.028],[x-.017,-.028]],'#314457');
  shape([[-.43,-.022],[.43,-.022],[.41,-.01],[-.41,-.01]],`rgba(71,220,255,${.3+bass*.7})`);
  c.restore();
}
