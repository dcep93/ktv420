import { destination, signDepth, signFont, signGreen } from './cinema/destinations';
import { streetlightGain } from './cinema/drive';
import { gta6HitPulse } from './gta6Effects';
import { GTA6_CYCLE, GTA6_INTERVALS, gta6Point, gta6RoadSlope, gta6Sections, gta6Tunnel, type Gta6Point, type Gta6View } from './gta6Route';
import { seed } from './stemScene';
import type { Gta6AudioFrame } from './gta6Audio';
import { gta6FixtureEnergy } from './gta6Effects';

export type Gta6Lights={bass:number;drums:number;vocals:number;other:number};
const rgba=(rgb:string,a:number)=>`rgba(${rgb},${Math.max(0,Math.min(1,a))})`;
function polygon(c:CanvasRenderingContext2D,points:Gta6Point[],fill:string|CanvasGradient) {
  c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.closePath();c.fillStyle=fill;c.fill();
}
function stroke(c:CanvasRenderingContext2D,points:Gta6Point[],color:string,width:number) {
  c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.strokeStyle=color;c.lineWidth=width;c.stroke();
}

export function drawGta6Sky(c:CanvasRenderingContext2D,v:Gta6View,d:number,l:Gta6Lights) {
  const {w,h,horizon}=v;
  const sky=c.createLinearGradient(0,0,0,horizon);
  sky.addColorStop(0,'#28204b');sky.addColorStop(.48,'#65448a');
  sky.addColorStop(.8,'#ba708c');sky.addColorStop(1,'#f3a47d');c.fillStyle=sky;c.fillRect(0,0,w,h);
  const haze=c.createRadialGradient(w*.65,horizon,0,w*.65,horizon,w*.5);
  haze.addColorStop(0,'rgba(251,139,157,.18)');haze.addColorStop(1,'rgba(203,109,159,0)');c.fillStyle=haze;c.fillRect(0,0,w,horizon);
  const drift=gta6RoadSlope(d+v.carZ)*v.focal*.35;
  c.fillStyle='#fff4d5'; c.beginPath(); c.arc(w*.28-drift*.35,h*.118,h*.04,0,Math.PI*2);c.fill();
  // Seeded layered skyline: broad silhouettes, rooftop machinery and tiny windows.
  for(let layer=0;layer<2;layer++)for(let i=-3;i<47;i++) {
    if(seed(i+layer*69)<.43)continue;
    const bw=w/38*(.65+seed(i+layer*90)*.6),x=i*w/38-drift*(.2+layer*.2);
    if(x+bw<0||x>w)continue;
    const bh=h*(.04+seed(i+layer*110+51)*(.11+layer*.025)),y=horizon+h*.02-bh;
    c.fillStyle=['#30233f','#211d35','#16182d'][layer];c.fillRect(x,y,bw,bh+h*.07);
    if(seed(i+layer*21)>.67)c.fillRect(x+bw*.35,y-h*.013,bw*.22,h*.016);
    c.fillStyle=rgba('133,155,220',.1+l.vocals*.79);c.fillRect(x,y,bw,Math.max(.5,h*.0012));
    for(let row=0;row<9;row++)for(let col=0;col<4;col++) {
      if(seed(i*91+row*7+col+layer*903)<.42)continue;
      c.fillStyle=rgba(layer===1?'247,171,165':'134,182,221',.04+seed(i+row+col)*.08+l.vocals*.9);
      c.fillRect(x+bw*(.14+col*.2),y+bh*(.12+row*.085),Math.max(.45,bw*.055),Math.max(.55,h*.0018));
    }
  }
  const ground=c.createLinearGradient(0,horizon,0,h);ground.addColorStop(0,'#15162b');ground.addColorStop(1,'#070c17');
  c.fillStyle=ground;c.fillRect(0,horizon+h*.05,w,h);
}

function building(c:CanvasRenderingContext2D,v:Gta6View,d:number,z:number,side:number,id:number,l:Gta6Lights,audio:Gta6AudioFrame) {
  const inner=side*(1.8+seed(id+13)*1.5),outer=inner+side*(.8+seed(id)*1.5),height=12+seed(id+71)*29;
  const p=(s:number,y:number,depth=z)=>gta6Point(v,d,depth,s,y);
  const far=z+22,base=p(inner,0),top=p(inner,height),edge=p(outer,height);
  const farEdge=p(inner,height,far);
  // Skip wholly offscreen facades before emitting their many small windows.
  if(Math.max(base.x,edge.x,farEdge.x)<-2||Math.min(base.x,edge.x,farEdge.x)>v.w+2)return;
  polygon(c,[p(inner,0,far),p(inner,height,far),top,base],'#11162a');
  polygon(c,[base,top,edge,p(outer,0)],id%2?'#17182f':'#1c1c34');
  stroke(c,[top,edge,p(outer,0)],rgba('129,94,223',.18+audio.otherBands[Math.abs(id)%5]*.36),Math.max(.5,top.scale*.07));
  for(let row=1;row<13;row++)for(let col=0;col<5;col++) {
    if(seed(id*83+row*13+col)<.28)continue;
    const s=inner+(outer-inner)*(.09+col*.18),s2=s+(outer-inner)*.08,y=height*(1-row/14);
    polygon(c,[p(s,y),p(s2,y),p(s2,y-height*.026),p(s,y-height*.026)],rgba(id%3?'139,188,236':'255,169,176',.05+seed(id+row+col)*.08+l.vocals*.9));
  }
  if(id%3===0) {
    const a=p(inner,height*.7),b=p(inner,height*.32);
    stroke(c,[a,b],rgba('255,217,153',.35+l.drums*.4),Math.max(1,a.scale*.23));
    stroke(c,[{x:a.x+side*a.scale*.22,y:a.y,scale:a.scale},{x:b.x+side*b.scale*.22,y:b.y,scale:b.scale}],rgba('112,229,255',.18+l.other*.22),Math.max(.5,a.scale*.08));
  }
}

function streetlight(c:CanvasRenderingContext2D,v:Gta6View,d:number,z:number,side:number,l:Gta6Lights) {
  const p=(s:number,y:number)=>gta6Point(v,d,z,s,y),foot=p(side*1.32,0),top=p(side*1.32,8),tip=p(side*.92,8.1);
  stroke(c,[foot,top,tip],'#354158',Math.max(.7,foot.scale*.1));
  c.save(); c.globalAlpha=streetlightGain(z);
  stroke(c,[p(side*.94,8.08),p(side*1.12,8.08)],rgba('255,231,190',.12+l.drums*.85),Math.max(1,foot.scale*.1));
  const radius=Math.max(1,foot.scale*(.24+l.drums*.24));
  const glow=c.createRadialGradient(tip.x,tip.y,0,tip.x,tip.y,radius*5);
  glow.addColorStop(0,rgba('255,200,119',.015+l.drums*.45));glow.addColorStop(1,'rgba(255,200,119,0)');
  c.fillStyle=glow;c.fillRect(tip.x-radius*5,tip.y-radius*5,radius*10,radius*10);
  const a=gta6Point(v,d,z,side*.81),b=gta6Point(v,d,z+15,side*.86);
  polygon(c,[{...a,x:a.x-foot.scale*.22},{...a,x:a.x+foot.scale*.22},{...b,x:b.x+b.scale*.12},{...b,x:b.x-b.scale*.12}],rgba('86,183,227',.05+l.bass*.1+l.drums*.08));
  c.restore();
}

function portal(c:CanvasRenderingContext2D,v:Gta6View,d:number,z:number,l:Gta6Lights) {
  const p=(side:number,y:number)=>gta6Point(v,d,z,side,y);
  // A real opaque entrance surround with an empty opening, not a scene overlay.
  polygon(c,[p(-1.9,0),p(-1.9,14),p(-1.12,14),p(-1.12,0)],'#283047');
  polygon(c,[p(1.12,0),p(1.12,14),p(1.9,14),p(1.9,0)],'#202a40');
  polygon(c,[p(-1.12,10),p(-1.12,14),p(1.12,14),p(1.12,10)],'#343249');
  stroke(c,[p(-1.12,0),p(-1.12,10),p(1.12,10),p(1.12,0)],rgba('96,214,247',.45+l.other*.4),Math.max(.7,v.focal/z*.11));
  for(const side of [-1,1]) {
    polygon(c,[p(side*.32,11),p(side*.32,11.55),p(side*.6,11.55),p(side*.6,11)],rgba('255,225,172',.5+l.drums*.45));
  }
}

export function destinationSign(c:CanvasRenderingContext2D,v:Gta6View,d:number,z:number,l:Gta6Lights,zoom=false) {
  const depth=signDepth(z,zoom), size=zoom?2:1, scale=size*v.focal/depth;
  const p=(side:number,y:number)=>gta6Point(v,d,depth,side*size,7.85+(y-7.85)*size);
  stroke(c,[gta6Point(v,d,depth,-1.2,0),p(-1.2/size,9.3),p(1.2/size,9.3),gta6Point(v,d,depth,1.2,0)],'#455165',Math.max(.6,scale*.13));
  for(const side of [-1,1]) {
    const left=side<0?-.95:.08,right=side<0?-.08:.95,top=p(left,9.35),bottom=p(right,7.85);
    polygon(c,[top,p(right,9.35),bottom,p(left,7.85)],signGreen);
    stroke(c,[top,p(right,9.35),bottom,p(left,7.85),top],rgba('255,224,174',.45+l.drums*.5),Math.max(.5,scale*.045));
    c.save();c.font=signFont(Math.max(.5,scale*.56));c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#ffffff';
    const label=p((left+right)/2,8.92);
    c.fillText(destination(Math.round((d+z-48)/192),side),label.x,label.y,Math.abs(bottom.x-top.x)*.85);
    c.restore();
    const mid=(left+right)/2;
    stroke(c,[p(mid,8.65),p(mid,8.03),p(mid-.05,8.32),p(mid,8.03),p(mid+.05,8.32)],rgba('255,226,179',.7+l.drums*.3),Math.max(.6,scale*.055));
    stroke(c,[p(left,9.4),p(right,9.4)],rgba('255,208,137',.25+l.drums*.7),Math.max(.5,scale*.08));
  }
}

export function drawGta6Road(c:CanvasRenderingContext2D,v:Gta6View,d:number,l:Gta6Lights,audio:Gta6AudioFrame) {
  const sections=gta6Sections(v,d);
  const beat=gta6HitPulse(audio.drumHits,audio.effectTime,9);
  for(let i=sections.length-2;i>=0;i--) {
    const near=sections[i],far=sections[i+1],world=d+(near+far)/2,tunnel=gta6Tunnel(world);
    const p=(z:number,side:number,height=0)=>gta6Point(v,d,z,side,height);
    const strip=(a:number,b:number,fill:string,height=0)=>polygon(c,[p(near,a,height),p(far,a,height),p(far,b,height),p(near,b,height)],fill);
    const grid=Math.floor(world/12),fade=1-near/v.far;
    const section=GTA6_INTERVALS.find(s=>world%GTA6_CYCLE>=s.start&&world%GTA6_CYCLE<s.end)!;
    const entry=Math.floor(world/GTA6_CYCLE)*GTA6_CYCLE+section.start-d;
    const throughEntrance=tunnel&&entry>v.near;
    if(throughEntrance) {
      // A bend can project distant interior walls beyond the entrance silhouette.
      // Those surfaces are only visible through the real opening, while the city
      // outside and the solid front facade retain their normal painter ordering.
      c.save();c.beginPath();
      for(const [j,[side,height]] of [[-1.12,0],[-1.12,10],[1.12,10],[1.12,0]].entries()) {
        const point=p(entry,side,height);if(j)c.lineTo(point.x,point.y);else c.moveTo(point.x,point.y);
      }
      c.closePath();c.clip();
    }
    strip(-3,3,tunnel?'#101625':'#131726');
    strip(-1.12,1.12,grid%2?'#151c2c':'#182031');
    strip(-1,1,grid%2?'#101727':'#121a29');
    // Fixture spill stays on the asphalt, so beats read even between lamp posts.
    if(beat>0)strip(-1,1,rgba('255,218,161',beat*.055));
    // Wet asphalt: reflected light is narrow and aligned with the road.
    for(const side of [-1,1]) {
      strip(side*.94,side*.99,rgba('17,180,226',.025+l.bass*.12));
      strip(side*.985,side*1.007,rgba('191,207,222',.25+l.bass*.13));
      strip(side*1.055,side*1.077,rgba('171,180,194',.23));
      if(grid%2===0)strip(side*.333-.009,side*.333+.009,rgba('193,207,224',.25+fade*.2));
      if(grid%4===0)strip(side*.7,side*.76,rgba('96,165,219',.025+l.bass*.075));
    }
    const fixture=gta6FixtureEnergy(audio,near);
    const fixtureLights={...l,drums:fixture};
    const mark=Math.abs((d+near)/12-Math.round((d+near)/12))<1e-6;
    const index=Math.round((d+near)/12);
    if(tunnel) {
      for(const side of [-1,1]) {
        polygon(c,[p(near,side*1.12),p(far,side*1.12),p(far,side*1.12,10),p(near,side*1.12,10)],grid%2?'#252b40':'#22283c');
        // Music changes the light on concrete, never the shape of the wall.
        polygon(c,[p(near,side*1.12),p(far,side*1.12),p(far,side*1.12,10),p(near,side*1.12,10)],rgba('162,143,192',l.vocals*.2));
        polygon(c,[p(near,side*1.12),p(far,side*1.12),p(far,side*1.12,.7),p(near,side*1.12,.7)],rgba('124,190,218',.025+audio.otherBands[side<0?1:3]*.16));
        for(let band=0;band<5;band++) {
          const y=.85+band*.2,energy=audio.otherBands[band];
          stroke(c,[p(far,side*1.115,y),p(near,side*1.115,y)],rgba('173,147,235',energy*.65),Math.max(.5,v.focal/near*(.035+energy*.06)));
        }
        for(const level of [.45,3.2,7.5])stroke(c,[p(far,side*1.12,level),p(near,side*1.12,level)],rgba(level===.45?'93,216,248':'128,139,175',level===.45?.2+l.bass*.16:.17),Math.max(.5,v.focal/near*.055));
      }
      polygon(c,[p(near,-1.12,10),p(far,-1.12,10),p(far,1.12,10),p(near,1.12,10)],grid%2?'#151b2d':'#1a2033');
      if(mark&&index%2===0) {
        stroke(c,[p(near,-1.12,0),p(near,-1.12,10),p(near,1.12,10),p(near,1.12,0)],'#4a4b62',Math.max(.6,v.focal/near*.22));
        for(const side of [-1,1]) {
          polygon(c,[p(near,side*.54,9.96),p(near+5,side*.54,9.96),p(near+5,side*.64,9.96),p(near,side*.64,9.96)],rgba('218,231,245',.12+fixture*.66+beat*1.1));
          polygon(c,[p(near,side*.37),p(near+10,side*.37),p(near+10,side*.68),p(near,side*.68)],rgba('174,200,225',.01+fixture*.16+beat*.28));
        }
      }
    } else if(mark) {
      if(index%16===0)for(const side of [-1,1])building(c,v,d,near,side,(index+side*17+800)%400,l,audio);
      if(index%4===0)for(const side of [-1,1])streetlight(c,v,d,near,side,fixtureLights);
      if(index%16===4)destinationSign(c,v,d,near,fixtureLights);
      // Low crash barriers continue the curve and catch city light.
    }
    if(!tunnel)for(const side of [-1,1]) {
      polygon(c,[p(near,side*1.13),p(far,side*1.13),p(far,side*1.13,.55),p(near,side*1.13,.55)],'#2b3147');
      stroke(c,[p(far,side*1.13,.56),p(near,side*1.13,.56)],rgba('127,152,194',.4+l.other*.25),Math.max(.5,v.focal/near*.06));
    }
    if(throughEntrance)c.restore();
    // Entrance geometry sits in the same far-to-near ordering as everything else.
    if(gta6Tunnel(d+near+.001)&&!gta6Tunnel(d+near-.001))portal(c,v,d,near,l);
  }
}
