export const GTA6_CYCLE = 4800;
export const GTA6_SPEED = 64;
export const GTA6_INTERVALS = [
  {start:0,end:640,tunnel:true}, {start:640,end:1720,tunnel:false},
  {start:1720,end:2160,tunnel:true}, {start:2160,end:3620,tunnel:false},
  {start:3620,end:4110,tunnel:true}, {start:4110,end:GTA6_CYCLE,tunnel:false},
] as const;
const wrap=(n:number)=>((n%GTA6_CYCLE)+GTA6_CYCLE)%GTA6_CYCLE;
export const gta6Time=(time:number)=>Number.isFinite(time)?Math.max(0,time):0;
// Reduce before multiplying so even the largest finite seek cannot overflow.
export const gta6Distance=(time:number)=>wrap((gta6Time(time)%(GTA6_CYCLE/GTA6_SPEED))*GTA6_SPEED+160);
export function gta6Tunnel(distance:number) {
  const d=wrap(distance);
  return GTA6_INTERVALS.find(s=>d>=s.start&&d<s.end)!.tunnel;
}
const K=Math.PI*2/GTA6_CYCLE;
export const gta6RoadX=(distance:number)=>80*Math.sin(wrap(distance)*K*2)+28*Math.sin(wrap(distance)*K*5);
export const gta6RoadSlope=(distance:number)=>160*K*Math.cos(wrap(distance)*K*2)+140*K*Math.cos(wrap(distance)*K*5);
export function gta6View(width:number,height:number) {
  const w=Math.max(1,width),h=Math.max(1,height),cameraHeight=Math.max(2.8,Math.min(5.8,8/(w/h)));
  const focal=Math.min(w*.9,h*1.3),horizon=h*.34,carZ=cameraHeight*focal/(h*.46);
  // The near cross-section must extend beyond BOTH vertical and horizontal
  // screen edges; otherwise a very wide canvas can see around a tunnel wall.
  const near=Math.min(cameraHeight*focal/(h*.78),5.8*focal/(w*.62));
  return {w,h,focal,horizon,carZ,cameraHeight,roadHalf:5.8,ceiling:10,near,far:840};
}
export type Gta6View=ReturnType<typeof gta6View>;
export type Gta6Point={x:number;y:number;scale:number};
/** Every road, tunnel and roadside surface uses this camera-relative curve. */
export function gta6Point(v:Gta6View,distance:number,z:number,side:number,elevation=0):Gta6Point {
  const depth=Math.max(v.near,z),carDistance=distance+v.carZ;
  const lateral=gta6RoadX(distance+depth)-gta6RoadX(carDistance)-(depth-v.carZ)*gta6RoadSlope(carDistance);
  const scale=v.focal/depth;
  return {x:v.w/2+(lateral+side*v.roadHalf)*scale,y:v.horizon+(v.cameraHeight-elevation)*scale,scale};
}
/** Fixed world marks plus exact portal boundaries prevent cut-off/snap artifacts. */
export function gta6Sections(v:Gta6View,distance:number) {
  const sections=[v.near,v.far];
  for(let z=v.near;z<v.far;z=z*1.22+1)sections.push(z);
  for(let world=Math.ceil((distance+v.near)/12)*12;world<distance+v.far;world+=12)sections.push(world-distance);
  for(const section of GTA6_INTERVALS) for(const lap of [0,1]) {
    const z=section.start+lap*GTA6_CYCLE-distance;
    if(z>v.near&&z<v.far)sections.push(z);
  }
  return [...new Set(sections)].sort((a,b)=>a-b);
}
